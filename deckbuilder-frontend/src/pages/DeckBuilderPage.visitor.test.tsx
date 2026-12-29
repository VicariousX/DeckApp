import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FakeSupabase, gate } from "../test/fakeSupabase";
import { seedCard, seedDeck, seedTag, USER_ID } from "../test/seedDeck";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, loading: false }));
const resolveImageUrl = async () => null;

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ ...auth }) }));
vi.mock("../auth/ArtPreferencesProvider", () => ({
  useArtPreferences: () => ({ resolveImageUrl, artRevision: 0, artByOracleId: new Map(), preferredPrintings: new Map() }),
}));
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchCollectionByIds: async () => ({ cards: [], error: null }),
  fetchDeckFacts: async () => ({ cards: [], error: null }),
  fetchCardById: async () => ({ card: null, error: null }),
  fetchCardSuggestions: async () => ({ cards: [], error: null }),
}));

import { ThemeProvider } from "../theme/ThemeProvider";
import { DeckBuilderPage } from "./DeckBuilderPage";
import { fetchDeckDetail } from "../services/deckService";

const STRANGER = { id: "22222222-2222-4222-8222-222222222222" };
const OWNER = { id: USER_ID };
const UNAVAILABLE = "This deck isn’t available";

let db: FakeSupabase;
let deckId: string;

function page() {
  return (
    <ThemeProvider>
      <MemoryRouter initialEntries={[`/deck/${deckId}`]}>
        <Routes>
          <Route path="/deck/:id" element={<DeckBuilderPage />} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

function signIn(user: { id: string } | null) {
  auth.user = user;
  db.viewer = user?.id ?? null;
}

async function settle(ms = 60) {
  await act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

beforeEach(() => {
  db = new FakeSupabase();
  deckId = seedDeck(db);
  const ramp = seedTag(db, deckId, "Ramp");
  seedCard(db, deckId, "Sol Ring", { tags: [ramp] });
  vi.stubGlobal("fetch", db.fetch);
  signIn(null);
});

describe("a public deck, signed out", () => {
  beforeEach(async () => {
    db.rows("decks")[0].is_public = true;
    render(page());
    await screen.findByText("Sol Ring");
    await settle();
  });

  it("shows the deck and its tags instead of the login page", () => {
    expect(screen.getByRole("heading", { name: "Test deck" })).toBeTruthy();
    expect(screen.queryByText("Login page")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /tags/i }));
    expect(screen.getByText("Ramp")).toBeTruthy();
    expect(screen.queryByPlaceholderText("New tag name")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Public decks" }).getAttribute("href")).toBe("/decks");
  });

  it("offers no way to edit it and sends no writes", async () => {
    expect(screen.queryByPlaceholderText("Card name…")).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    fireEvent.contextMenu(screen.getByText("Sol Ring"));
    const menu = screen.getByRole("menu");
    expect(menu.textContent).not.toMatch(/Remove|Move to|Add to deck/);
    expect(screen.queryByRole("radiogroup", { name: "Board" })).toBeNull();
    expect(screen.queryByLabelText("Increase quantity")).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });

    fireEvent.click(screen.getByRole("button", { name: "Deck" }));
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Format" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(screen.getByRole("dialog", { name: "Export deck" })).toBeTruthy();
    await settle();
    expect(db.writes()).toEqual([]);
  });
});

describe("a private deck stays private", () => {
  it.each([["signed out", null], ["signed in as someone else", STRANGER]])("when %s", async (_, user) => {
    signIn(user);
    render(page());
    await screen.findByText(UNAVAILABLE);
    expect(screen.queryByText("Sol Ring")).toBeNull();
    expect(screen.queryByText("Test deck")).toBeNull();
    expect(screen.queryByRole("link", { name: "Play" })).toBeNull();
    expect(Boolean(screen.queryByRole("link", { name: "Log in" }))).toBe(user === null);
  });

  it("looks the same as a deck that does not exist", async () => {
    const first = render(page());
    await screen.findByText(UNAVAILABLE);
    const hidden = first.container.textContent;
    first.unmount();
    db.tables = {};
    deckId = "33333333-3333-4333-8333-333333333333";
    const second = render(page());
    await screen.findByText(UNAVAILABLE);
    expect(second.container.textContent).toBe(hidden);
  });

  it("disappears when its owner signs out on the page", async () => {
    signIn(OWNER);
    const view = render(page());
    await screen.findByText("Sol Ring");
    await settle();
    signIn(null);
    view.rerender(page());
    expect(screen.queryByText("Sol Ring")).toBeNull();
    await screen.findByText(UNAVAILABLE);
  });

  it("is not shown from memory while the server is still answering", async () => {
    signIn(OWNER);
    await fetchDeckDetail(deckId);
    signIn(null);
    const hold = gate();
    db.before = () => hold.opened;
    render(page());
    await settle(20);
    expect(screen.queryByText("Sol Ring")).toBeNull();
    expect(screen.queryByText("Test deck")).toBeNull();
    expect(screen.getByLabelText("Loading deck")).toBeTruthy();
    hold.open();
    await screen.findByText(UNAVAILABLE);
  });

  it("disappears for a visitor who comes back after it was made private", async () => {
    db.rows("decks")[0].is_public = true;
    const first = render(page());
    await screen.findByText("Sol Ring");
    await settle();
    first.unmount();
    db.rows("decks")[0].is_public = false;
    render(page());
    await screen.findByText(UNAVAILABLE);
    expect(screen.queryByText("Sol Ring")).toBeNull();
  });

  it("opens for its owner after they log in", async () => {
    const view = render(page());
    await screen.findByText(UNAVAILABLE);
    signIn(OWNER);
    view.rerender(page());
    await screen.findByText("Sol Ring");
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    await waitFor(() => expect(screen.getByPlaceholderText("Card name…")).toBeTruthy());
  });
});
