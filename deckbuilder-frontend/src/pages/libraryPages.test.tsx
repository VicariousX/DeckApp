import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FakeSupabase } from "../test/fakeSupabase";

const ME = "11111111-1111-4111-8111-111111111111";
const CARD = { id: "aaaaaaaa-0000-4000-8000-000000000001", oracle_id: "bbbbbbbb-0000-4000-8000-000000000001", name: "Sol Ring", type_line: "Artifact", mana_cost: "{1}", cmc: 1, color_identity: [] };
const auth = vi.hoisted(() => ({ user: null as { id: string } | null, loading: false }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ ...auth }) }));
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchCardById: async () => ({ card: CARD, error: null }),
}));

import { CardContextMenu } from "../components/CardContextMenu";
import { ThemeProvider } from "../theme/ThemeProvider";
import { MyDecksPage } from "./MyDecksPage";

let db: FakeSupabase;

beforeEach(() => {
  db = new FakeSupabase();
  vi.stubGlobal("fetch", db.fetch);
  auth.user = { id: ME };
});

const library = () => render(<ThemeProvider><MyDecksPage /></ThemeProvider>, { wrapper: MemoryRouter });

const deck = (id: string, owner: string, name: string) => ({
  id, user_id: owner, name, format: "commander", is_public: false, colors_known: true, color_identity: [], created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
});

it("keeps the decks on screen when they can't be read again, and never shows them to someone else", async () => {
  db.rows("decks").push(deck("d1", ME, "Mine"));
  const first = library();
  await screen.findByText("Mine");
  // The list is kept for the next visit once everything has loaded.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  first.unmount();

  db.before = (request) => (request.table === "decks" ? { status: 400, body: { message: "No answer", code: "x", details: null, hint: null } } : undefined);
  const second = library();
  await screen.findByText("No answer");
  expect(screen.getByText("Mine")).toBeTruthy();
  second.unmount();

  auth.user = { id: "someone-else" };
  library();
  expect(screen.queryByText("Mine")).toBeNull();
  await screen.findByText("No answer");
});

it("a card added to a drawer or deck from the card menu is saved whole", async () => {
  db.rows("drawers").push({ id: "w1", user_id: ME, name: "Ramp", sort_order: 0 });
  db.rows("decks").push(deck("d1", ME, "Mine"));
  render(
    <CardContextMenu x={0} y={0} target={{ scryfallId: CARD.id, oracleId: CARD.oracle_id, name: CARD.name }} onClose={() => {}} onEnhance={() => {}} onOpenModal={() => {}} />,
    { wrapper: MemoryRouter },
  );
  fireEvent.click(screen.getByRole("button", { name: /Add to drawer/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Ramp" }));
  await screen.findByText("Added to drawer");
  expect(db.rows("drawer_cards")).toMatchObject([{ drawer_id: "w1", oracle_id: CARD.oracle_id }]);
  expect(db.rows("user_cards")).toMatchObject([{ oracle_id: CARD.oracle_id, name: "Sol Ring" }]);

  fireEvent.click(screen.getByRole("button", { name: "Add to deck" }));
  fireEvent.click(await screen.findByRole("button", { name: "Mine" }));
  await waitFor(() => expect(db.rows("deck_cards")).toMatchObject([{ name: "Sol Ring", mana_cost: "{1}", cmc: 1, board: "main" }]));
});
