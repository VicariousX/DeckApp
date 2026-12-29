import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshCursor, pullFeed } from "./engine";
import { DEFAULT_FEED } from "./tune";

const calls: string[] = [];
let inFlight = 0;
let most = 0;
let empty = new Set<string>();

vi.mock("../../services/feedService", () => ({
  sampleMarks: async (mechanicId: string, relation: string | null, offset: number, limit: number) => {
    calls.push(mechanicId);
    inFlight += 1;
    most = Math.max(most, inFlight);
    await new Promise((done) => setTimeout(done, 1));
    inFlight -= 1;
    if (empty.has(mechanicId)) return [];
    return Array.from({ length: limit }, (_, index) => ({
      oracle_id: `${mechanicId}-${relation}-${offset + index}`,
      mechanic_id: mechanicId,
      relation: "both",
    }));
  },
}));

const signal = { owned: new Set<string>(), known: new Map<string, { cause: number; benefit: number }>() };

beforeEach(() => {
  calls.length = 0;
  most = 0;
  empty = new Set();
});

describe("pullFeed", () => {
  it("looks mechanics up together, once each", async () => {
    const { picks } = await pullFeed(DEFAULT_FEED, signal, freshCursor(), 15);
    expect(picks).toHaveLength(15);
    expect(new Set(picks.map((pick) => pick.oracleId)).size).toBe(15);
    expect(new Set(calls).size).toBe(calls.length);
    expect(most).toBeGreaterThan(5);
  });

  it("uses what it already fetched before asking again", async () => {
    const cursor = freshCursor();
    const tune = { ...DEFAULT_FEED, weights: { ramp: 100 } };
    const first = await pullFeed(tune, signal, cursor, 5);
    const before = calls.length;
    const second = await pullFeed(tune, signal, cursor, 5);
    const ids = [...first.picks, ...second.picks].map((pick) => pick.oracleId);
    expect(new Set(ids).size).toBe(ids.length);
    if (first.picks.every((pick) => pick.mechanicId === "ramp")) expect(calls.length).toBe(before);
  });

  it("fills in from others when a mechanic has no cards", async () => {
    await pullFeed(DEFAULT_FEED, signal, { ...freshCursor(), salt: 5 }, 15);
    empty = new Set(calls.slice(0, 6));
    const { picks } = await pullFeed(DEFAULT_FEED, signal, { ...freshCursor(), salt: 5 }, 15);
    expect(picks).toHaveLength(15);
    expect(picks.some((pick) => empty.has(pick.mechanicId))).toBe(false);
  });
});
