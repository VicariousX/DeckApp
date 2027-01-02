import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FakeSupabase } from "../test/fakeSupabase";

const ME = "11111111-1111-4111-8111-111111111111";
const ORACLE = "bbbbbbbb-0000-4000-8000-000000000001";
const print = (id: string, set: string) => ({
  id, oracle_id: ORACLE, name: "Sol Ring", type_line: "Artifact", set, set_name: set, rarity: "common", collector_number: "1", layout: "normal", image_uris: { normal: `https://img.test/${id}.jpg` },
});
const [FIRST, CHOSEN] = [print("aaaaaaaa-0000-4000-8000-000000000001", "one"), print("aaaaaaaa-0000-4000-8000-000000000002", "two")];

vi.mock("../auth/AuthProvider", () => {
  const user = { id: "11111111-1111-4111-8111-111111111111" };
  return { useAuth: () => ({ user, loading: false }) };
});
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchCardById: async () => ({ card: FIRST, error: null }),
  fetchRulings: async () => ({ rulings: [], error: null }),
  fetchPrintings: async () => ({ cards: [FIRST, CHOSEN], error: null }),
}));

import { ArtPreferencesProvider } from "../auth/ArtPreferencesProvider";
import { ThemeProvider } from "../theme/ThemeProvider";
import { CardPage } from "./CardPage";

let db: FakeSupabase;
beforeEach(() => {
  db = new FakeSupabase();
  vi.stubGlobal("fetch", db.fetch);
});

it("the artwork tab of a card with a chosen printing settles instead of asking for it again and again", async () => {
  db.rows("user_card_art").push({ id: "x", user_id: ME, oracle_id: ORACLE, preferred_scryfall_id: CHOSEN.id, custom_front_path: null, custom_back_path: null, notes: null });
  render(
    <ThemeProvider>
      <ArtPreferencesProvider>
        <MemoryRouter initialEntries={[`/card/${FIRST.id}`]}>
          <Routes>
            <Route path="/card/:id" element={<CardPage />} />
          </Routes>
        </MemoryRouter>
      </ArtPreferencesProvider>
    </ThemeProvider>
  );
  fireEvent.click(await screen.findByRole("tab", { name: "Artwork" }));
  const asked = () => db.log.filter((item) => item.table === "user_card_art").length;
  await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
  const before = asked();
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
  expect(asked()).toBe(before);
  expect(before).toBeLessThan(6);
});
