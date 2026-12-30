import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { loadCombos, newColumn, saveCombos, type ComboCard } from "../../lib/combos";
import type { ScryfallCard } from "../../types/scryfallCard";

vi.mock("../../auth/AuthProvider", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));
vi.mock("../../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../../lib/scryfallApi")>()),
  fetchAutocomplete: async (typed: string) => ({ names: typed.startsWith("sol") ? ["Sol Ring"] : [], error: null }),
  fetchNamedCard: async (name: string) => ({ card: { id: name, oracle_id: name.toLowerCase(), name }, error: null }),
}));

const card = (name: string): ComboCard => ({ id: name, oracle_id: name.toLowerCase(), scryfall_id: name, name, type_line: "" });
const opened = { id: "Impact Tremors", oracle_id: "impact tremors", name: "Impact Tremors", type_line: "Enchantment" } as ScryfallCard;

/** Every store is remembered for the life of the page, so each test starts from a new one. */
async function openTab() {
  vi.resetModules();
  const { LinksTab } = await import("./LinksTab");
  render(<LinksTab card={opened} />, { wrapper: MemoryRouter });
}

beforeEach(() => {
  saveCombos(null, [
    {
      id: "ping",
      name: "Damage per goblin",
      kind: "synergy",
      updated_at: "",
      columns: [
        { ...newColumn("Token maker"), id: "maker", cards: [card("Krenko")] },
        { ...newColumn("Payoff"), id: "payoff", cards: [card("Purphoros")] },
      ],
    },
  ]);
});

async function lookUp(text: string, name: RegExp) {
  fireEvent.change(screen.getByLabelText("Works with…"), { target: { value: text } });
  fireEvent.click(await screen.findByRole("button", { name }));
}

describe("the Links tab", () => {
  it("shows what a partner already does, and joins that link as a swap", async () => {
    await openTab();
    expect(screen.getByText("Not in a combo or synergy yet.")).toBeTruthy();
    await lookUp("kren", /Krenko/);
    expect(screen.getByRole("heading", { name: "Krenko is already in a link" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Same job as Purphoros" }));
    expect(screen.getByText("One of these two")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));

    const list = loadCombos(null);
    expect(list).toHaveLength(1);
    expect(list[0].columns.map((column) => column.cards.map((c) => c.name))).toEqual([["Krenko"], ["Purphoros", "Impact Tremors"]]);
    expect(screen.getByRole("button", { name: "Edit Damage per goblin" })).toBeTruthy();
  });

  it("makes a new link when something else happens, or when the partner has none", async () => {
    await openTab();
    await lookUp("kren", /Krenko/);
    fireEvent.click(screen.getByRole("button", { name: "New link" }));
    fireEvent.click(screen.getByRole("button", { name: "Draws cards" }));
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(loadCombos(null).map((combo) => combo.name)).toEqual(["Draws cards", "Damage per goblin"]);

    await lookUp("sol", /Sol Ring/);
    expect(await screen.findByRole("button", { name: "Remove Sol Ring" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove Impact Tremors" })).toBeTruthy();
  });
});
