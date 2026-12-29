import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScryfallCard } from "../types/scryfallCard";

const reads = vi.hoisted(() => [] as string[]);
const inserts = vi.hoisted(() => [] as string[]);
const prefs = vi.hoisted(() => ({ artByOracleId: new Map(), preferredPrintings: new Map(), artRevision: 0 }));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("../auth/ArtPreferencesProvider", () => ({ useArtPreferences: () => prefs }));
vi.mock("../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));
vi.mock("../hooks/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    from(table: string) {
      reads.push(table);
      const answer = { data: [], error: null };
      const query: Record<string, unknown> = {
        then: (done: (value: typeof answer) => unknown) => Promise.resolve(answer).then(done),
        maybeSingle: async () => ({ data: null, error: null }),
      };
      for (const name of ["select", "eq", "in", "or", "order", "insert"]) query[name] = () => {
        if (name === "insert") inserts.push(table);
        return query;
      };
      return query;
    },
  },
}));

import { rememberCards } from "../lib/scryfallApi";
import { CardInspectorModal } from "./CardInspectorModal";

function card(id: string, name: string, more: Partial<ScryfallCard> = {}): ScryfallCard {
  return {
    id, oracle_id: `o-${id}`, name, type_line: "Creature", oracle_text: `${name} text`, set: "tst", set_name: "Test",
    rarity: "common", collector_number: "1", layout: "normal", image_uris: { normal: `${id}.jpg` }, ...more,
  };
}

const cards = [
  card("a", "Alpha", { power: "0", toughness: "3", legalities: { commander: "legal", legacy: "banned", modern: "not_legal" } }),
  card("b", "Beta", {
    card_faces: [
      { name: "Day", type_line: "Creature", mana_cost: "{1}", oracle_text: "day text", power: "2", toughness: "2" },
      { name: "Night", type_line: "Creature Werewolf", oracle_text: "night text", power: "4", toughness: "5" },
    ],
  }),
];

const closed = vi.fn();
function Browse() {
  const [at, setAt] = useState(0);
  return (
    <MemoryRouter>
      <CardInspectorModal
        scryfallId={cards[at].id}
        onClose={closed}
        hasPrev={at > 0}
        hasNext={at < cards.length - 1}
        onPrev={() => setAt(at - 1)}
        onNext={() => setAt(at + 1)}
      />
    </MemoryRouter>
  );
}

const tab = () => screen.getAllByRole("tab", { selected: true })[0].textContent;
const root = () => document.querySelector("[data-modal-root]");

beforeEach(() => {
  reads.length = 0;
  inserts.length = 0;
  closed.mockReset();
  rememberCards(cards);
  Element.prototype.animate = vi.fn() as never;
  window.matchMedia = (() => ({ matches: false })) as never;
});
afterEach(cleanup);

describe("card modal", () => {
  it("changes cards with left and right, in the same modal and on the same tab", () => {
    render(<Browse />);
    const before = root();
    expect(screen.getByText("Alpha text")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "ArrowDown" });
    fireEvent.keyDown(document.body, { key: "ArrowDown" });
    expect(tab()).toBe("Places");
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(screen.getByRole("group", { name: "Beta" })).toBeTruthy();
    expect(tab()).toBe("Places");
    expect(root()).toBe(before);
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(screen.getByRole("group", { name: "Alpha" })).toBeTruthy();
  });

  it("reads no drawers until the Places tab is opened, and makes none", async () => {
    render(<Browse />);
    await new Promise((done) => setTimeout(done, 20));
    expect(reads).toEqual([]);
    fireEvent.click(screen.getByRole("tab", { name: "Places" }));
    await vi.waitFor(() => expect(screen.getByText("Not in a drawer.")).toBeTruthy());
    expect(reads).toContain("drawers");
    expect(inserts).toEqual([]);
  });

  it("lets Escape leave a field before it closes the modal", () => {
    render(<Browse />);
    const field = document.createElement("input");
    document.querySelector("[data-own-escape]")!.append(field);
    field.focus();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(closed).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(field);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("shows stats, legality and both faces", () => {
    render(<Browse />);
    expect(screen.getByText("0/3")).toBeTruthy();
    const legality = screen.getByLabelText("Format legality").textContent;
    expect(legality).toContain("✓ Commander");
    expect(legality).toContain("Legacy banned");
    expect(legality).toContain("Modern not legal");
    fireEvent.click(screen.getByLabelText("Next card"));
    expect(screen.getByText("2/2")).toBeTruthy();
    expect(screen.getByText("4/5")).toBeTruthy();
    expect(screen.getByText("Creature Werewolf")).toBeTruthy();
  });

  it("brings the tools out on hover or focus, and keeps them out where nothing hovers", async () => {
    render(<Browse />);
    const rail = () => screen.getByLabelText("Tools for Alpha", { selector: "[role=group]" });
    expect(rail().hasAttribute("inert")).toBe(false);
    cleanup();
    window.matchMedia = ((query: string) => ({ matches: query.includes("hover") })) as never;
    render(<Browse />);
    const face = screen.getByRole("group", { name: "Alpha" });
    expect(rail().hasAttribute("inert")).toBe(true);
    fireEvent.pointerEnter(face);
    expect(rail().hasAttribute("inert")).toBe(false);
    fireEvent.pointerLeave(face);
    await vi.waitFor(() => expect(rail().hasAttribute("inert")).toBe(true));
    fireEvent.focus(face);
    expect(rail().hasAttribute("inert")).toBe(false);
  });

  it("asks where the card goes from the Add button", async () => {
    render(<Browse />);
    fireEvent.click(screen.getByLabelText("Add: Alpha"));
    await vi.waitFor(() => expect(document.querySelectorAll("[data-modal-root]").length).toBe(2));
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(screen.getByLabelText("Add: Alpha")).toBeTruthy();
  });
});
