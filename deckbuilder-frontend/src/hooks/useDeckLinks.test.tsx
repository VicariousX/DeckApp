import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { DeckCard } from "../types/deck";

const asked = vi.hoisted(() => [] as string[][]);
const reset = vi.hoisted(() => ({ combos: () => {} }));
vi.mock("../services/mechanicMarkService", () => ({
  listMarksForOracles: async (ids: string[]) => {
    asked.push(ids);
    const mark = (oracle_id: string, mechanic_id: string, relation: string, status = "locked") => ({ oracle_id, mechanic_id, relation, status });
    return { marks: [mark("krenko", "creature-tokens", "cause"), mark("tremors", "etb", "benefit"), mark("purphoros", "etb", "benefit"), mark("bolt", "etb", "benefit", "proposed")], error: null };
  },
}));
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
  const store = { refresh() {}, add: (combo: Combo) => set([...combos, combo]), update: () => {}, remove: () => {} };
  return {
    comboStore: () => store,
    useCombos: () => ({ combos: useSyncExternalStore((tell) => { heard.add(tell); return () => heard.delete(tell); }, () => combos), loaded: true, error: null, unsaved: false }),
  };
});

beforeEach(() => {
  localStorage.clear();
  asked.length = 0;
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
});

it("keeps a hidden one hidden in that deck only", async () => {
  const first = await open();
  await waitFor(() => expect(first.result.current.suggestions.total).toBe(1));
  act(() => first.result.current.hide(first.result.current.suggestions.list[0]));
  const other = await open(true, "e");
  await waitFor(() => expect(other.result.current.suggestions.total).toBe(1));
});
