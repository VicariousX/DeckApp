import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { DeckCard } from "../types/deck";

const asked = vi.hoisted(() => [] as string[][]);
const reset = vi.hoisted(() => ({ combos: () => {} }));
vi.mock("../services/mechanicMarkService", () => ({
  onMarksChanged: () => () => {},
  listScopes: async () => new Map(),
  scopeKey: (card: string, mark: string) => `${card} ${mark}`,
  listMarksForOracles: async (ids: string[]) => {
    asked.push(ids);
    const mark = (oracle_id: string, mechanic_id: string, relation: string, status = "locked") => ({ oracle_id, mechanic_id, relation, status });
    return { marks: [mark("krenko", "creature-tokens", "cause"), mark("tremors", "etb", "benefit"), mark("purphoros", "etb", "benefit"), ...ids.filter((id) => id.startsWith("gain")).map((id) => mark(id, "etb", "benefit")), mark("bolt", "etb", "benefit", "proposed")], error: null };
  },
}));
const confirmed = vi.hoisted(() => ({ asked: [] as string[][], combos: [] as unknown[] }));
vi.mock("../services/comboCheck", () => ({ confirmCombos: async (cards: string[]) => (confirmed.asked.push(cards), { combos: confirmed.combos, complete: true }) }));
const down = vi.hoisted(() => ({ from: () => { throw new Error("offline"); } }));
vi.mock("../lib/supabaseClient", () => ({ supabase: down }));
vi.mock("../lib/catalog/db", () => ({ getPreferredPrintsByOracle: async () => new Map() }));

const card = (name: string, board = "main") => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "", cmc: 1, board }) as DeckCard;
const cards = [card("krenko"), card("tremors"), card("bolt"), card("unplayed", "maybe")];

/** The store is remembered for the life of the page, so each test starts from a new one. */
async function open(tab = true, deckId = "d", held = cards) {
  vi.resetModules();
  const { useDeckLinks } = await import("./useDeckLinks");
  return renderHook((props: { open: boolean }) => useDeckLinks("me", held, [], { deckId, open: props.open }), { initialProps: { open: tab } });
}

vi.mock("../services/comboStore", async () => {
  const { useSyncExternalStore } = await import("react");
  type Combo = import("../lib/combos").ComboLock;
  let combos: Combo[] = [];
  const heard = new Set<() => void>();
  const set = (next: Combo[]) => { combos = next; heard.forEach((tell) => tell()); };
  reset.combos = () => set([]);
  const store = { refresh() {}, add: (combo: Combo) => set([...combos, combo]), update: (id: string, next: (combo: Combo) => Combo) => set(combos.map((combo) => (combo.id === id ? next(combo) : combo))), remove: () => {} };
  return {
    comboStore: () => store,
    useCombos: () => ({ combos: useSyncExternalStore((tell) => { heard.add(tell); return () => heard.delete(tell); }, () => combos), loaded: true, error: null, unsaved: false }),
  };
});

beforeEach(() => {
  localStorage.clear();
  asked.length = 0;
  confirmed.asked.length = 0;
  confirmed.combos = [];
  reset.combos();
});

it("reads the marks of the played cards, and only once the combos are open", async () => {
  const { result, rerender } = await open(false);
  expect(asked).toEqual([]);
  rerender({ open: true });
  await waitFor(() => expect(result.current.suggestions.list.map((item) => item.id)).toEqual(["etb"]));
  expect(asked).toEqual([["bolt", "krenko", "tremors"]]);
  expect(result.current.combos).toEqual([]);
});

it("keeps a suggestion as a synergy of the person's own", async () => {
  const { result } = await open();
  await waitFor(() => expect(result.current.suggestions.total).toBe(1));
  act(() => result.current.keep(result.current.suggestions.list[0]));
  expect(result.current.combos).toMatchObject([{ name: "Creatures entering", kind: "synergy" }]);
  expect(JSON.stringify(result.current.combos)).not.toContain("suggest:");
  expect(result.current.suggestions.total).toBe(0);
  expect(result.current.links[0].ready).toBe(true);
});

it("takes a card out of a suggestion in every deck, and puts it back", async () => {
  const held = [...cards, card("purphoros")];
  const { result } = await open(true, "d", held);
  const names = (at = result) => at.current.suggestions.list.flatMap((item) => item.combo.columns.map((part) => part.cards.map((one) => one.name)));
  await waitFor(() => expect(names()).toEqual([["krenko"], ["purphoros", "tremors"]]));
  act(() => result.current.suggestions.takeOut(result.current.suggestions.list[0], "tremors"));
  expect(names()).toEqual([["krenko"], ["purphoros"]]);
  expect(result.current.suggestions.taken).toMatchObject([{ name: "tremors", from: "Creatures entering", side: "benefit" }]);

  const other = await open(true, "e");
  await waitFor(() => expect(other.result.current.suggestions.loading).toBe(false));
  expect(other.result.current.suggestions).toMatchObject({ total: 0, taken: [{ name: "tremors" }] });
  act(() => other.result.current.suggestions.putBack(other.result.current.suggestions.taken[0]));
  expect(other.result.current.suggestions).toMatchObject({ total: 1, taken: [] });
});

it("hides one, brings it back, and settles one that was changed before saving", async () => {
  const { result } = await open();
  await waitFor(() => expect(result.current.suggestions.total).toBe(1));
  act(() => result.current.hide(result.current.suggestions.list[0]));
  expect(result.current.suggestions).toMatchObject({ total: 0, hidden: 1 });
  act(() => result.current.suggestions.unhide());
  act(() => result.current.adjust(result.current.suggestions.list[0]));
  expect(result.current.draft).toMatchObject({ editing: null, result: "Creatures entering" });
  act(() => result.current.change((draft) => ({ ...draft, result: "Pings" })));
  act(() => result.current.save());
  expect(result.current.combos.map((combo) => combo.name)).toEqual(["Pings"]);
  expect(result.current.suggestions.total).toBe(0);
});

it("counts what was kept in one deck as kept in another, and only asks about cards that are new", async () => {
  const first = await open();
  await waitFor(() => expect(first.result.current.suggestions.total).toBe(1));
  act(() => first.result.current.keep(first.result.current.suggestions.list[0]));

  const same = await open(true, "e");
  await waitFor(() => expect(same.result.current.suggestions.loading).toBe(false));
  expect(same.result.current.suggestions.total).toBe(0);
  expect(same.result.current.links).toMatchObject([{ ready: true, combo: { name: "Creatures entering" } }]);

  const more = await open(true, "f", [...cards, card("purphoros")]);
  await waitFor(() => expect(more.result.current.suggestions.total).toBe(1));
  expect(more.result.current.suggestions.list[0].combo.columns.map((part) => part.cards.map((item) => item.name))).toEqual([["krenko"], ["purphoros"]]);
  act(() => more.result.current.keep(more.result.current.suggestions.list[0]));
  // It joins the synergy kept before, so there is still one.
  expect(more.result.current.combos.map((combo) => combo.columns.map((part) => part.cards.map((item) => item.name)))).toEqual([[["krenko"], ["tremors", "purphoros"]]]);
  expect(more.result.current.suggestions.total).toBe(0);
});

it("brings up the cards that were left out once the first ones are kept, a few at a time", async () => {
  const many = [card("krenko"), ...Array.from({ length: 9 }, (_, i) => card(`gain${i}`))];
  const { result } = await open(true, "g", many);
  await waitFor(() => expect(result.current.suggestions.total).toBe(1));
  expect(result.current.suggestions.list[0].more).toHaveLength(3);
  act(() => result.current.keep(result.current.suggestions.list[0]));
  expect(result.current.suggestions.list[0]).toMatchObject({ more: [], into: { name: "Creatures entering" } });
  expect(result.current.suggestions.list[0].combo.columns[1].cards.map((item) => item.name)).toEqual(["gain6", "gain7", "gain8"]);
  act(() => result.current.keep(result.current.suggestions.list[0]));
  expect(result.current.suggestions.total).toBe(0);
  expect(result.current.combos[0].columns[1].cards).toHaveLength(9);
});

it("keeps every card of a suggestion once all are shown", async () => {
  const many = [card("krenko"), ...Array.from({ length: 9 }, (_, i) => card(`gain${i}`))];
  const { result } = await open(true, "g", many);
  await waitFor(() => expect(result.current.suggestions.total).toBe(1));
  act(() => result.current.suggestions.widen(result.current.suggestions.list[0], true));
  expect(result.current.suggestions.list[0]).toMatchObject({ more: [] });
  act(() => result.current.keep(result.current.suggestions.list[0]));
  expect(result.current.combos[0].columns[1].cards).toHaveLength(9);
  expect(result.current.suggestions.total).toBe(0);
});

it("keeps a hidden one hidden in that deck only", async () => {
  const first = await open();
  await waitFor(() => expect(first.result.current.suggestions.total).toBe(1));
  act(() => first.result.current.hide(first.result.current.suggestions.list[0]));
  const other = await open(true, "e");
  await waitFor(() => expect(other.result.current.suggestions.total).toBe(1));
});

it("shows a confirmed combo the deck holds, apart from suggestions, and saves it as the person's own", async () => {
  confirmed.combos = [{ id: "1-2", cards: ["krenko", "bolt"], makes: ["Infinite damage"], outcome: "repeat", steps: "", before: "", mana: "", also: [], url: "" }];
  const { result, rerender } = await open(false);
  expect(confirmed.asked).toEqual([]);
  rerender({ open: true });
  await waitFor(() => expect(result.current.found).toHaveLength(1));
  // A card on the maybe board isn't in the deck.
  expect(confirmed.asked).toEqual([["bolt", "krenko", "tremors"]]);
  act(() => result.current.saveFound(result.current.found[0]));
  expect(result.current.combos).toMatchObject([{ name: "Infinite damage", kind: "combo", outcome: "repeat" }]);
  expect(JSON.stringify(result.current.combos)).not.toContain("found:");
  expect(result.current.found).toEqual([]);
});

it("takes two cards apart and leaves the rest, in every deck", async () => {
  const { result } = await open(true, "d", [...cards, card("purphoros")]);
  await waitFor(() => expect(result.current.suggestions.total).toBe(1));
  act(() => void result.current.suggestions.takeApart(result.current.suggestions.list[0], "krenko", "tremors"));
  expect(result.current.suggestions.list[0].combo.columns[1].cards.map((one) => one.name)).toEqual(["purphoros"]);
  expect(result.current.suggestions.taken).toMatchObject([{ name: "krenko with tremors", from: "Creatures entering" }]);
  act(() => result.current.suggestions.putBack(result.current.suggestions.taken[0]));
  expect(result.current.suggestions.list[0].combo.columns[1].cards).toHaveLength(2);
});

it("remembers what was hidden in other decks, and what was left out when one was kept", async () => {
  for (const deck of ["a", "b"]) {
    const { result } = await open(true, deck);
    await waitFor(() => expect(result.current.suggestions.total).toBe(1));
    act(() => void result.current.hide(result.current.suggestions.list[0]));
  }
  const { result } = await open(true, "c", [...cards, card("purphoros")]);
  await waitFor(() => expect(result.current.suggestions.list[0]?.hiddenIn).toBe(2));
  act(() => void result.current.adopt(result.current.suggestions.list[0], (combo) => ({ ...combo, columns: combo.columns.map((part) => ({ ...part, cards: part.cards.filter((one) => one.name !== "tremors") })) })));
  expect(JSON.parse(localStorage.getItem("deckapp.suggest.dropped")!)).toEqual({ etb: ["tremors"] });
});
