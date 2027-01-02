import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createTableFromDeck, reducePlay } from "../lib/playtest/engine";
import { loadLiveTable, saveLiveTable } from "../lib/playtest/settings";
import type { DeckDetail } from "../types/deck";

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../auth/ArtPreferencesProvider", () => {
  // The page starts over when this changes, so it has to stay the same one.
  const art = { resolveImageUrl: async () => null };
  return { useArtPreferences: () => art };
});

import { PlaytestPage } from "./PlaytestPage";

const row = (id: string, name: string, type_line: string, board: string) => ({
  id, deck_id: "d", scryfall_id: id, oracle_id: id, name, type_line, board, quantity: 1, mana_cost: "", cmc: 2,
});

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } }));
  const detail = {
    deck: { id: "d", name: "Test deck", format: "commander" },
    cards: [row("c1", "Atraxa", "Legendary Creature", "commander"), row("c2", "Shock", "Instant", "main")],
  } as unknown as DeckDetail;
  saveLiveTable("d", createTableFromDeck(detail, {}));
});

const open = () =>
  render(
    <MemoryRouter initialEntries={["/play/d"]}>
      <Routes>
        <Route path="/play/:id" element={<PlaytestPage />} />
      </Routes>
    </MemoryRouter>
  );

const seat = () => loadLiveTable("d")!.seats[0];
const names = (zone: "battlefield" | "graveyard" | "command" | "hand") => seat().zones[zone].map((card) => card.name);

async function cast(name: string) {
  fireEvent.contextMenu(await screen.findByText(name));
  fireEvent.click(screen.getByRole("button", { name: "More ▸" }));
  fireEvent.click(screen.getByRole("button", { name: "Cast" }));
  return within(screen.getByLabelText("Stack"));
}

it("a cast commander waits on the stack, resolves to the battlefield, and costs more next time", async () => {
  open();
  const stack = await cast("Atraxa");
  expect(names("command")).toEqual([]);
  fireEvent.click(stack.getByRole("button", { name: "Resolve" }));
  expect(names("battlefield")).toEqual(["Atraxa"]);
  expect(seat().commanderTax).toBe(2);
  expect(screen.queryByLabelText("Stack")).toBeNull();
});

it("a resolved instant goes to the graveyard", async () => {
  open();
  fireEvent.click((await cast("Shock")).getByRole("button", { name: "Resolve" }));
  expect(names("graveyard")).toEqual(["Shock"]);
});

it("leaves browser shortcuts alone", async () => {
  open();
  fireEvent.mouseEnter(await screen.findByText("Shock"));
  fireEvent.keyDown(window, { key: "g", ctrlKey: true });
  expect(names("hand")).toEqual(["Shock"]);
});

it("shows what a die rolled", async () => {
  const { container } = open();
  await screen.findByText("Shock");
  fireEvent.contextMenu(container.firstElementChild!);
  fireEvent.click(screen.getByRole("button", { name: "Roll / flip ▸" }));
  fireEvent.click(screen.getByRole("button", { name: "d20" }));
  expect(screen.getByText(/^d20 = \d+$/)).toBeTruthy();
});

it("a token is as it was left after the page is opened again", async () => {
  let table = loadLiveTable("d")!;
  const before = table;
  const mine = table.seats[0].id;
  table = reducePlay(table, {
    type: "addToken", seatId: mine,
    card: { oracleId: "t", scryfallId: "t", name: "Saproling", typeLine: "Token Creature", manaCost: "", face: 0, tapped: false, facedown: false, counters: {}, token: true, controllerSeat: mine },
  });
  const made = table.seats[0].zones.battlefield[0].instanceId;
  table = reducePlay(table, { type: "tap", instanceId: made, tapped: true });
  saveLiveTable("d", table);
  // What an older version also kept: the moves, which made new tokens when they were played again.
  localStorage.setItem("deckapp.playTable.d.journal", JSON.stringify({ seq: 2, actions: [], snapshots: [{ seq: 0, state: before }] }));
  open();
  await screen.findByText("Saproling");
  expect(seat().zones.battlefield).toMatchObject([{ instanceId: made, tapped: true }]);
  expect(localStorage.getItem("deckapp.playTable.d.journal")).toBeNull();
});
