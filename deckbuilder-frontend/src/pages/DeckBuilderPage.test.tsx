import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FakeSupabase, gate, nextId } from "../test/fakeSupabase";
import { savedList, seedCard, seedDeck, seedTag, USER_ID } from "../test/seedDeck";
import type { CardSuggestion } from "../lib/scryfallApi";

const user = { id: "11111111-1111-4111-8111-111111111111" };
const resolveImageUrl = async () => null;
let suggestions: CardSuggestion[] = [];

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user, loading: false }) }));
vi.mock("../auth/ArtPreferencesProvider", () => ({
  useArtPreferences: () => ({ resolveImageUrl, artRevision: 0, artByOracleId: new Map(), preferredPrintings: new Map() }),
}));
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchCollectionByIds: async () => ({ cards: [], error: null }),
  fetchDeckFacts: async () => ({ cards: [], error: null }),
  fetchCardById: async () => ({ card: null, error: null }),
  fetchCardSuggestions: async () => ({ cards: suggestions, error: null }),
}));

import { ThemeProvider } from "../theme/ThemeProvider";
import { DeckBuilderPage } from "./DeckBuilderPage";

let db: FakeSupabase;
let deckId: string;

function openDeck() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[`/deck/${deckId}`]}>
        <Routes>
          <Route path="/deck/:id" element={<DeckBuilderPage />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

function suggestion(name: string): CardSuggestion {
  return { id: nextId(), oracle_id: nextId(), name, mana_cost: null, type_line: "Artifact", cmc: 1, color_identity: [], image: null, oracle_text: null };
}

/** Types a name and picks the suggestion, which is how a card is normally added. */
async function addCard(name: string) {
  suggestions = [suggestion(name)];
  const input = screen.getByPlaceholderText("Card name…");
  fireEvent.change(input, { target: { value: name } });
  await act(() => new Promise((resolve) => setTimeout(resolve, 230)));
  fireEvent.keyDown(input, { key: "Enter" });
}

function openMenu(name: string) {
  fireEvent.contextMenu(screen.getByText(name));
  return within(screen.getByRole("menu"));
}

function closeMenu() {
  fireEvent.keyDown(document, { key: "Escape" });
}

function removeCard(name: string) {
  fireEvent.click(openMenu(name).getByText("Remove"));
}

function tapPlus(name: string, times: number) {
  const menu = openMenu(name);
  for (let i = 0; i < times; i += 1) fireEvent.click(menu.getByLabelText("Increase quantity"));
  closeMenu();
}

function shownQuantity(name: string) {
  const text = openMenu(name).getByLabelText<HTMLInputElement>("Quantity").value;
  closeMenu();
  return text;
}

function undo() {
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
}

async function openTags() {
  fireEvent.click(screen.getByRole("tab", { name: /tags/i }));
  await screen.findByPlaceholderText("New tag name");
}

function createTag(name: string) {
  fireEvent.change(screen.getByPlaceholderText("New tag name"), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Create tag" }));
}

/** Long enough for every write to land, including ones that should not have been sent. */
async function settle(ms = 150) {
  await act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

function saved() {
  return savedList(db, deckId);
}

beforeEach(() => {
  db = new FakeSupabase();
  deckId = seedDeck(db);
  vi.stubGlobal("fetch", db.fetch);
  vi.stubGlobal("confirm", () => true);
  expect(user.id).toBe(USER_ID);
});

describe("deck page: each edit reaches the server", () => {
  beforeEach(async () => {
    seedCard(db, deckId, "Sol Ring");
    openDeck();
    await screen.findByText("Sol Ring");
    await settle(20);
  });

  it("adds a card", async () => {
    await addCard("Arcane Signet");
    expect(screen.getByText("Arcane Signet")).toBeTruthy();
    await waitFor(() => expect(saved()).toEqual(["1 Arcane Signet @main", "1 Sol Ring @main"]));
  });

  it("changes a quantity", async () => {
    tapPlus("Sol Ring", 1);
    expect(shownQuantity("Sol Ring")).toBe("2");
    await waitFor(() => expect(saved()).toEqual(["2 Sol Ring @main"]));
  });

  it("saves a quantity typed in the menu", async () => {
    const field = openMenu("Sol Ring").getByLabelText("Quantity");
    field.focus();
    fireEvent.change(field, { target: { value: "12" } });
    fireEvent.mouseDown(document.body);
    expect(shownQuantity("Sol Ring")).toBe("12");
    await waitFor(() => expect(saved()).toEqual(["12 Sol Ring @main"]));
  });

  it("moves a card to another board", async () => {
    const menu = openMenu("Sol Ring");
    fireEvent.click(menu.getByRole("radio", { name: "Side" }));
    await waitFor(() => expect(saved()).toEqual(["1 Sol Ring @side"]));
    expect(screen.getByText("Sol Ring")).toBeTruthy();
  });

  it("removes a card", async () => {
    removeCard("Sol Ring");
    expect(screen.queryByText("Sol Ring")).toBeNull();
    await waitFor(() => expect(saved()).toEqual([]));
  });

  it("checks for themes when the deck is marked complete", async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Deck\b/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Complete" }));
    expect((await screen.findByText(/Colorless stays locked/)).textContent).toContain("could not be checked");
    expect(db.rows("decks")[0].completed_at).not.toBeNull();
  });

  it("clears the complete mark when the list changes", async () => {
    db.rows("decks")[0].completed_at = "2026-12-02T00:00:00.000Z";
    tapPlus("Sol Ring", 1);
    await waitFor(() => expect(db.rows("decks")[0].completed_at).toBeNull());
  });
});

describe("deck page: edits are not lost", () => {
  it("keeps a card that was added while a reopened deck was still refreshing", async () => {
    seedCard(db, deckId, "Sol Ring");
    const first = openDeck();
    await screen.findByText("Sol Ring");
    await settle(20);
    first.unmount();

    const refresh = gate();
    db.after = (request) => {
      if (request.method === "GET" && request.table === "deck_cards" && request.params.get("order")) return refresh.opened;
    };
    openDeck();
    await screen.findByText("Sol Ring");
    await addCard("Arcane Signet");
    await settle(50);
    refresh.open();
    await settle();

    expect(screen.getByText("Arcane Signet")).toBeTruthy();
    expect(saved()).toEqual(["1 Arcane Signet @main", "1 Sol Ring @main"]);
  });

  it("saves the last quantity when an earlier write is slow", async () => {
    seedCard(db, deckId, "Island");
    openDeck();
    await screen.findByText("Island");
    await settle(20);
    let slow = true;
    db.before = async (request) => {
      if (request.method !== "PATCH" || request.table !== "deck_cards" || !slow) return;
      slow = false;
      await new Promise((resolve) => setTimeout(resolve, 80));
    };
    tapPlus("Island", 4);
    expect(shownQuantity("Island")).toBe("5");
    await settle(250);
    expect(saved()).toEqual(["5 Island @main"]);
  });

  it("keeps a change on screen while the connection is down, then saves it", async () => {
    seedCard(db, deckId, "Island");
    openDeck();
    await screen.findByText("Island");
    await settle(20);
    let down = true;
    db.before = (request) => {
      if (down && request.table === "deck_cards" && request.method !== "GET") throw new TypeError("Failed to fetch");
    };
    tapPlus("Island", 2);
    await settle();
    expect(shownQuantity("Island")).toBe("3");
    down = false;
    window.dispatchEvent(new Event("online"));
    await settle();
    expect(saved()).toEqual(["3 Island @main"]);
  });
});

describe("deck page: undo", () => {
  it("brings back a removed card with its tags", async () => {
    const ramp = seedTag(db, deckId, "Ramp");
    seedCard(db, deckId, "Sol Ring", { tags: [ramp] });
    openDeck();
    await screen.findByText("Sol Ring");
    await settle(20);
    removeCard("Sol Ring");
    await waitFor(() => expect(saved()).toEqual([]));
    undo();
    expect(screen.getByText("Sol Ring")).toBeTruthy();
    await settle();
    expect(saved()).toEqual(["1 Sol Ring @main #Ramp"]);
  });

  it("undoes a quantity change by itself before the action that came before it", async () => {
    seedCard(db, deckId, "Sol Ring");
    seedCard(db, deckId, "Island");
    openDeck();
    await screen.findByText("Island");
    await settle(20);
    removeCard("Sol Ring");
    tapPlus("Island", 1);
    await settle();
    undo();
    await settle();
    expect(saved()).toEqual(["1 Island @main"]);
    undo();
    await settle();
    expect(saved()).toEqual(["1 Island @main", "1 Sol Ring @main"]);
  });
});

describe("deck page: tags show before the server answers", () => {
  const server = { release: () => {} };

  beforeEach(async () => {
    seedTag(db, deckId, "Ramp");
    openDeck();
    await screen.findByRole("tab", { name: /tags/i });
    await openTags();
    await screen.findByText("Ramp");
    await settle(20);
    const hold = gate();
    server.release = hold.open;
    db.before = (request) => (request.table === "deck_tags" ? hold.opened : undefined);
  });

  function savedTags() {
    return db.rows("deck_tags").map((tag) => tag.name).sort();
  }

  it("when creating", async () => {
    createTag("Draw");
    await settle(20);
    expect(screen.getByText("Draw")).toBeTruthy();
    server.release();
    await settle();
    expect(savedTags()).toEqual(["Draw", "Ramp"]);
  });

  it("when renaming", async () => {
    fireEvent.click(screen.getByText("Ramp"));
    const input = screen.getByLabelText("Rename Ramp");
    fireEvent.change(input, { target: { value: "Mana" } });
    fireEvent.submit(input);
    await settle(20);
    expect(screen.getByText("Mana")).toBeTruthy();
    server.release();
    await settle();
    expect(savedTags()).toEqual(["Mana"]);
  });

  it("when deleting", async () => {
    fireEvent.click(screen.getByLabelText("Delete Ramp"));
    await settle(20);
    expect(screen.queryByText("Ramp")).toBeNull();
    server.release();
    await settle();
    expect(savedTags()).toEqual([]);
  });
});

describe("the deck bar", () => {
  beforeEach(async () => {
    seedCard(db, deckId, "Sol Ring");
    seedCard(db, deckId, "Island");
    openDeck();
    await screen.findByText("Sol Ring");
  });

  it("keeps view and deck settings in their own menus, and Escape closes them", () => {
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect(within(screen.getByRole("dialog", { name: "View" })).getByRole("button", { name: "Images" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Deck" }));
    const menu = within(screen.getByRole("dialog", { name: "Deck" }));
    expect(menu.getByRole("combobox", { name: "Format" })).toBeTruthy();
    fireEvent.click(menu.getByRole("button", { name: "Export" }));
    expect(screen.queryByRole("dialog", { name: "Deck" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Export deck" }).textContent).toContain("Sol Ring");
    fireEvent.click(screen.getByRole("button", { name: "Deck" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Deck" })).getByRole("button", { name: "Import" }));
    expect(screen.getByRole("dialog", { name: "Import cards" })).toBeTruthy();
  });

  it("finds cards in the deck", () => {
    fireEvent.change(screen.getByLabelText("Find in this deck"), { target: { value: "sol" } });
    expect(screen.queryByText("Island")).toBeNull();
    expect(screen.getByText("Sol Ring")).toBeTruthy();
  });

  it("adds to the board that is picked", async () => {
    fireEvent.change(screen.getByLabelText("Add to"), { target: { value: "side" } });
    await addCard("Arcane Signet");
    await waitFor(() => expect(saved()).toContain("1 Arcane Signet @side"));
  });
});

describe("deck page: several cards and columns at once", () => {
  beforeEach(async () => {
    const ramp = seedTag(db, deckId, "Ramp");
    seedTag(db, deckId, "Draw");
    seedCard(db, deckId, "Sol Ring", { tags: [ramp] });
    seedCard(db, deckId, "Island");
    seedCard(db, deckId, "Forest");
  });

  async function openAs(group: string) {
    localStorage.setItem("deckapp.tabView.deck", JSON.stringify({ view: "text", group, sort: "default", sortDir: "asc", filter: "" }));
    openDeck();
    await screen.findByText("Sol Ring");
    await settle(20);
  }

  const columns = () =>
    [...document.querySelectorAll<HTMLElement>('[data-cols="main"]')]
      .sort((a, b) => Number(a.dataset.colAt) - Number(b.dataset.colAt))
      .map((el) => el.dataset.colName);

  it("tags and moves the picked cards, one undo step each", async () => {
    await openAs("type");
    fireEvent.click(screen.getByText("Sol Ring"), { ctrlKey: true });
    fireEvent.click(screen.getByText("Forest"), { shiftKey: true });
    const bar = within(screen.getByRole("region", { name: "Selected cards" }));
    expect(bar.getByText("3 selected")).toBeTruthy();
    fireEvent.click(screen.getByText("Island"));
    expect(bar.getByText("2 selected")).toBeTruthy();

    const draw = (bar.getByRole("option", { name: "Draw" }) as HTMLOptionElement).value;
    fireEvent.change(bar.getByLabelText("Tag selected cards"), { target: { value: draw } });
    fireEvent.change(bar.getByLabelText("Move selected cards to"), { target: { value: "maybe" } });
    await waitFor(() => expect(saved()).toEqual(["1 Forest @maybe #Draw", "1 Island @main", "1 Sol Ring @maybe #Draw #Ramp"]));
    expect(screen.queryByRole("region", { name: "Selected cards" })).toBeNull();

    undo();
    await waitFor(() => expect(saved()).toEqual(["1 Forest @main #Draw", "1 Island @main", "1 Sol Ring @main #Draw #Ramp"]));
    undo();
    await waitFor(() => expect(saved()).toEqual(["1 Forest @main", "1 Island @main", "1 Sol Ring @main #Ramp"]));
  });

  it("reorders tag columns, and undo puts them back", async () => {
    await openAs("tag");
    expect(columns()).toEqual(["Ramp", "Untagged"]);
    fireEvent.keyDown(screen.getByRole("button", { name: /Move Untagged column/ }), { key: "ArrowLeft" });
    expect(columns()).toEqual(["Untagged", "Ramp"]);
    undo();
    expect(columns()).toEqual(["Ramp", "Untagged"]);
  });
});
