import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { loadCombos, newColumn, saveCombos, type ComboCard } from "../lib/combos";

const lookup = vi.hoisted(() => ({ open: null as null | (() => void), textCalls: 0 }));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchAutocomplete: async () => ({ names: [], error: null }),
  fetchNamedCard: async (name: string) => {
    await new Promise<void>((resolve) => (lookup.open = resolve));
    return { card: { id: name, oracle_id: name, name }, error: null };
  },
  fetchCardsByNames: async (names: string[]) => {
    lookup.textCalls += 1;
    return {
      byName: new Map(names.map((name) => [name.toLowerCase(), { id: name, name, oracle_text: "Draw two cards." }])),
      notFound: [],
      error: null,
    };
  },
}));
vi.mock("../services/mechanicMarkService", async (original) => ({
  ...(await original<typeof import("../services/mechanicMarkService")>()),
  listMarksForOracles: async () => ({ marks: [], error: null }),
}));

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "Instant" });

/** Every store is remembered for the life of the page, so each test starts from a new one. */
async function openPage() {
  vi.resetModules();
  const { CombosPage } = await import("./CombosPage");
  render(<CombosPage />, { wrapper: MemoryRouter });
}

beforeEach(() => {
  lookup.textCalls = 0;
  saveCombos(null, [
    {
      id: "c1",
      name: "Wheel",
      updated_at: "",
      columns: [
        { ...newColumn("Draw"), id: "a", cards: [card("Opt"), card("Shock")] },
        { ...newColumn("More"), id: "b", cards: [card("Ponder")] },
      ],
    },
  ]);
});

const openView = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("Combos page", () => {
  it("opens on the web, where a picked link shows its cards and keeps a note", async () => {
    await openPage();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Wheel, combo" }), { key: "Enter" });
    const note = await screen.findByLabelText("What Draw does here");
    fireEvent.change(note, { target: { value: "Digs for the rest" } });
    fireEvent.blur(note);
    expect(loadCombos(null)[0].columns[0].note).toBe("Digs for the rest");
    fireEvent.click(screen.getByRole("button", { name: /^Opt/, expanded: false }));
    expect(await screen.findByText("Draw two cards.")).toBeTruthy();
  });

  it("removes one card and leaves the rest", async () => {
    await openPage();
    openView("One of each");
    fireEvent.click(screen.getByRole("button", { name: "Remove Opt" }));
    expect(screen.queryByRole("button", { name: "Remove Opt" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Shock" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove Ponder" })).toBeTruthy();
  });

  it("keeps a rename made while a card is being looked up", async () => {
    await openPage();
    openView("One of each");
    const box = screen.getAllByPlaceholderText("Add card…")[0];
    fireEvent.change(box, { target: { value: "Brainstorm" } });
    fireEvent.keyDown(box, { key: "Enter" });
    fireEvent.change(screen.getByDisplayValue("Wheel"), { target: { value: "Renamed" } });
    lookup.open!();
    await waitFor(() => expect(screen.getByTitle("Brainstorm")).toBeTruthy());
    expect(screen.getByDisplayValue("Renamed")).toBeTruthy();
  });

  it("finds shared mechanics from rules text on the map", async () => {
    await openPage();
    openView("Synergy map");
    expect(await screen.findByRole("heading", { name: "Draw" })).toBeTruthy();
    expect(lookup.textCalls).toBe(1);
  });
});
