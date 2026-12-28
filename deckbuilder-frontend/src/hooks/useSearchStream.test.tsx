import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import type { ScryfallCard } from "../types/scryfallCard";

const world = vi.hoisted(() => ({
  marks: {} as Record<string, string[]>,
  cards: [] as ScryfallCard[],
  /** Which cards Scryfall returns for the part of a query that is not about ids. */
  live: {} as Record<string, string[]>,
  pageSize: 175,
  searches: [] as string[],
}));

vi.mock("../services/mechanicMarkService", () => ({
  oracleIdsForMechanic: async (id: string) => ({ ids: world.marks[id] ?? [], error: null }),
}));
vi.mock("../lib/scryfallApi", () => ({
  rememberCards: () => {},
  fetchCardsByOracleIds: async (ids: string[]) => ({ cards: world.cards.filter((c) => ids.includes(c.oracle_id!)), error: null }),
}));
vi.mock("../lib/scryfallProxy", () => ({
  fetchProxiedScryfall: async (path: string) => {
    const params = new URL(path, "http://x").searchParams;
    const q = params.get("q")!;
    const page = Number(params.get("page"));
    world.searches.push(q);
    const asked = [...q.matchAll(/oracleid:(\S+?)(?=[)\s])/g)].map((m) => m[1]);
    const base = q.replace(/ \(oracleid:.*\)$/, "");
    const hits = (world.live[base] ?? []).filter((id) => !asked.length || asked.includes(id));
    const slice = hits.slice((page - 1) * world.pageSize, page * world.pageSize);
    if (!slice.length) return new Response(JSON.stringify({ status: 404 }), { status: 404 });
    return new Response(
      JSON.stringify({
        data: slice.map((id) => world.cards.find((c) => c.oracle_id === id)),
        total_cards: hits.length,
        has_more: hits.length > page * world.pageSize,
      })
    );
  },
}));

import { useSearchStream } from "./useSearchStream";

const id = (n: number) => `id-${String(n).padStart(33, "0")}`;
const ids = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => id(from + i));

async function search(query: string) {
  const hook = renderHook(({ q }) => useSearchStream(q, "", "asc"), { initialProps: { q: query } });
  await settled(hook.result);
  return hook;
}

async function settled(result: { current: ReturnType<typeof useSearchStream> }) {
  await waitFor(() => expect(result.current.mechLoading || result.current.isLoading).toBe(false));
}

const found = (cards: ScryfallCard[]) => cards.map((c) => c.oracle_id).sort();

beforeEach(() => {
  world.cards = ids(0, 4000).map((oracle_id, n) => ({ id: oracle_id, oracle_id, name: `Card ${n}`, type_line: n % 2 ? "Elf" : "Goblin" }) as ScryfallCard);
  world.marks = {};
  world.live = {};
  world.pageSize = 175;
  world.searches = [];
});

describe("useSearchStream", () => {
  it("finds marked cards that are far down the Scryfall results", async () => {
    world.live["set:big"] = ids(0, 4000);
    world.marks.tokens = [id(5), id(3990)];
    const { result } = await search("mech:tokens set:big");
    expect(found(result.current.mechCards)).toEqual([id(5), id(3990)]);
    expect(result.current.mechPartial).toBe(false);
    expect(world.searches).toHaveLength(1);
  });

  it("reads the results instead when that takes fewer requests", async () => {
    world.live["set:big"] = ids(0, 400);
    world.marks.tokens = ids(300, 1500);
    const { result } = await search("mech:tokens set:big");
    expect(found(result.current.mechCards)).toEqual(ids(300, 400));
    expect(world.searches).toHaveLength(3);
  });

  it("says when a search was too big to finish", async () => {
    world.pageSize = 10;
    world.live["set:big"] = ids(0, 4000);
    world.marks.tokens = ids(0, 3000);
    const { result } = await search("mech:tokens set:big");
    expect(result.current.mechPartial).toBe(true);
    expect(world.searches).toHaveLength(40);
  });

  it("narrows by the filters it knows before asking Scryfall", async () => {
    world.live["t:elf set:big"] = ids(0, 4000).filter((_, n) => n % 2);
    world.marks.tokens = ids(0, 30);
    const { result } = await search("mech:tokens t:elf set:big");
    expect(result.current.mechCards).toHaveLength(15);
    expect(world.searches).toHaveLength(1);
  });

  it("leaves excluded marks out of a normal search, skipping emptied pages", async () => {
    world.pageSize = 2;
    world.live["t:elf"] = ids(0, 5);
    world.marks.tokens = ids(0, 3);
    const { result } = await search("-mech:tokens t:elf");
    await waitFor(() => expect(found(result.current.cards)).toEqual([id(3)]));
    expect(result.current.totalIsLimit).toBe(true);
    expect(result.current.hasMoreApi).toBe(true);
    expect(result.current.mechError).toBeNull();
  });

  it("joins marks and Scryfall conditions with or", async () => {
    world.live["set:one"] = [id(1), id(2)];
    world.marks.tokens = [id(2), id(9)];
    const { result } = await search("mech:tokens or set:one");
    expect(found(result.current.mechCards)).toEqual([id(1), id(2), id(9)]);
  });

  it("treats no matches as an empty result, and forgets the previous search", async () => {
    world.live["set:one"] = [id(1)];
    const hook = await search("set:one");
    expect(found(hook.result.current.scrollCards)).toEqual([id(1)]);
    hook.rerender({ q: "set:none" });
    await waitFor(() => expect(hook.result.current.cards).toEqual([]));
    await settled(hook.result);
    expect(hook.result.current.isError).toBe(false);
    expect(hook.result.current.scrollCards).toEqual([]);
  });
});
