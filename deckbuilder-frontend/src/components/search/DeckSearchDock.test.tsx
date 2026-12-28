import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ScryfallCard } from "../../types/scryfallCard";

const cards = Array.from({ length: 40 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return { id: `id-${n}`, oracle_id: `oracle-${n}`, name: `Card ${n}`, type_line: "Creature" };
}) as unknown as ScryfallCard[];
const goApiPage = vi.fn();
const resolveImageUrl = async () => null;

vi.mock("../../hooks/useSearchStream", () => ({
  useSearchStream: () => ({
    collected: false,
    mechCards: [],
    stream: [{ page: 1, cards }],
    cards,
    total: 80,
    hasMoreApi: true,
    apiPage: 1,
    scrollCards: cards,
    scrollStartIndexFor: () => 0,
    goApiPage,
  }),
}));
vi.mock("../../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../../auth/ArtPreferencesProvider", () => ({
  useArtPreferences: () => ({ resolveImageUrl, artRevision: 0, artByOracleId: new Map(), preferredPrintings: new Map() }),
}));
vi.mock("../../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../../lib/scryfallApi")>()),
  fetchCardById: async () => ({ card: null, error: null }),
  fetchCollectionByIds: async () => ({ cards: [], error: null }),
}));

import { ThemeProvider } from "../../theme/ThemeProvider";
import { DeckSearchDock } from "./DeckSearchDock";

const onAddCard = vi.fn();
const onUndoAdd = vi.fn();
const onBoard = vi.fn();

function dock(open = true) {
  return (
    <ThemeProvider><MemoryRouter>
      <DeckSearchDock
        open={open}
        onAddCard={onAddCard}
        onUndoAdd={onUndoAdd}
        onClose={() => {}}
        countInDeck={(card) => (card.name === "Card 02" ? 3 : 0)}
        target={{ boards: [{ id: "main" }, { id: "side" }], board: "main", onBoard }}
      />
    </MemoryRouter></ThemeProvider>
  );
}

const nameField = () => screen.getByLabelText<HTMLInputElement>("Card name");
const button = (name: string) => screen.getByRole("button", { name });

function search(text: string) {
  fireEvent.change(nameField(), { target: { value: text } });
  fireEvent.click(button("Search"));
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
});

describe("deck search dock", () => {
  it("folds the filters away after a search and brings them back as they were", () => {
    render(dock());
    search("elf");
    expect(screen.queryByLabelText("Card name")).toBeNull();
    fireEvent.click(button("Edit search"));
    expect(nameField().value).toBe("elf");
  });

  it("keeps filters when the mode changes and when search is closed", () => {
    const view = render(dock());
    fireEvent.change(nameField(), { target: { value: "elf" } });
    fireEvent.click(button("Standard"));
    fireEvent.click(button("Simple"));
    expect(nameField().value).toBe("elf");
    view.rerender(dock(false));
    view.rerender(dock());
    expect(nameField().value).toBe("elf");
  });

  it("does not share filters between tabs", () => {
    render(dock());
    fireEvent.change(nameField(), { target: { value: "elf" } });
    fireEvent.click(button("New search tab"));
    expect(nameField().value).toBe("");
    fireEvent.click(button("Close search 2"));
    expect(nameField().value).toBe("elf");
  });

  it("shows one page of cards at a time, in the chosen direction", () => {
    render(dock());
    search("card");
    expect(screen.getAllByRole("button", { name: /^Add Card/ })).toHaveLength(30);
    fireEvent.click(button("Next"));
    expect(screen.getAllByRole("button", { name: /^Add Card/ })).toHaveLength(10);
    fireEvent.click(button("Next"));
    expect(goApiPage).toHaveBeenCalledWith(2);
    fireEvent.click(button("A → Z"));
    expect(screen.getAllByRole("button", { name: /^Add Card/ })[0].getAttribute("aria-label")).toBe("Add Card 40");
  });

  it("adds, removes and picks the board from the results", () => {
    render(dock());
    search("card");
    fireEvent.click(button("Add Card 01"));
    expect(onAddCard).toHaveBeenCalledWith(cards[0]);
    const row = within(screen.getByRole("group", { name: "Card 02" }));
    expect(row.getByText("3")).toBeTruthy();
    fireEvent.click(row.getByRole("button", { name: "Remove one Card 02" }));
    expect(onUndoAdd).toHaveBeenCalledWith(cards[1]);
    fireEvent.click(screen.getByRole("radio", { name: "Side" }));
    expect(onBoard).toHaveBeenCalledWith("side");
  });

  it("resizes within limits, remembers the width and resets it", () => {
    const width = () => document.documentElement.style.getPropertyValue("--deck-search-w");
    localStorage.setItem("deckapp.deckSearchWidth", "5000");
    const view = render(dock());
    // The window is 1024px wide and the deck keeps 420px of it.
    expect(width()).toBe("604px");
    const edge = screen.getByRole("separator", { name: "Resize search" });
    fireEvent.keyDown(edge, { key: "ArrowRight" });
    expect(width()).toBe("320px");
    expect(localStorage.getItem("deckapp.deckSearchWidth")).toBe("320");
    view.rerender(dock(false));
    expect(width()).toBe("");
    view.rerender(dock());
    expect(width()).toBe("320px");
    fireEvent.doubleClick(screen.getByRole("separator", { name: "Resize search" }));
    expect(width()).toBe("");
    expect(localStorage.getItem("deckapp.deckSearchWidth")).toBeNull();
  });
});
