import { MECHANICS, mechanicById } from "../mechanics/catalog";
import { weightSlots, effectiveWeights } from "./tune";
import type { FeedTune } from "./tune";
import { sampleMarks, type FeedSignal, type MarkSample } from "../../services/feedService";

export type FeedPick = {
  oracleId: string;
  reason: "new" | "synergy";
  mechanicId: string;
  mechanic: string;
  note: string;
};

export type FeedCursor = {
  salt: number;
  seen: Set<string>;
  offsets: Map<string, number>;
  /** Marks already fetched and not used yet, by mechanic and side. */
  ready: Map<string, MarkSample[]>;
};

type Side = "cause" | "benefit" | null;

const SAMPLE = 12;
/** How many mechanics to look ahead when the planned ones came up short. */
const AHEAD = 8;

export function freshCursor(): FeedCursor {
  return { salt: Math.floor(Math.random() * 1_000_000) + 1, seen: new Set(), offsets: new Map(), ready: new Map() };
}

function shuffle(ids: string[], salt: number): string[] {
  const copy = ids.slice();
  let state = salt || 1;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const swap = state % (index + 1);
    const next = copy[swap];
    copy[swap] = copy[index];
    copy[index] = next;
  }
  return copy;
}

function noteFor(reason: "new" | "synergy", relation: string | null, name: string): string {
  if (reason === "new") return `New mechanic · ${name}`;
  if (relation === "cause") return `Feeds your ${name}`;
  return `Pays off your ${name}`;
}

const keyOf = (mechanicId: string, relation: Side) => `${mechanicId}:${relation ?? "any"}`;

async function refill(cursor: FeedCursor, mechanicId: string, relation: Side) {
  const key = keyOf(mechanicId, relation);
  const offset = cursor.offsets.get(key) ?? Math.floor(cursor.salt % 17);
  const rows = await sampleMarks(mechanicId, relation, offset, SAMPLE);
  // Past the last mark, so the next round starts over.
  cursor.offsets.set(key, rows.length ? offset + rows.length : 0);
  cursor.ready.set(key, rows);
}

/** Fetches the marks for several mechanics at once, so picking from them does not wait on each in turn. */
async function warm(cursor: FeedCursor, wanted: { id: string; relation: Side }[]) {
  const missing = new Map(
    wanted.filter((item) => !cursor.ready.has(keyOf(item.id, item.relation))).map((item) => [keyOf(item.id, item.relation), item])
  );
  await Promise.all([...missing.values()].map((item) => refill(cursor, item.id, item.relation)));
}

async function take(
  cursor: FeedCursor,
  owned: Set<string>,
  skipOwned: boolean,
  mechanicId: string,
  relation: Side,
  reason: "new" | "synergy",
  cooling: Set<string>
): Promise<FeedPick | null> {
  const key = keyOf(mechanicId, relation);
  if (!cursor.ready.has(key)) await refill(cursor, mechanicId, relation);
  const rows = cursor.ready.get(key) ?? [];
  const def = mechanicById(mechanicId);
  const name = def?.name ?? mechanicId;
  while (rows.length) {
    const row = rows.shift()!;
    if (!rows.length) cursor.ready.delete(key);
    const oracleId = row.oracle_id.toLowerCase();
    if (cursor.seen.has(oracleId) || cooling.has(oracleId)) continue;
    if (skipOwned && owned.has(oracleId)) continue;
    cursor.seen.add(oracleId);
    return {
      oracleId,
      reason,
      mechanicId,
      mechanic: name,
      note: noteFor(reason, relation, name),
    };
  }
  cursor.ready.delete(key);
  return null;
}

export async function pullFeed(
  tune: FeedTune,
  signal: FeedSignal,
  cursor: FeedCursor,
  count: number,
  cooling: Set<string> = new Set()
): Promise<{ picks: FeedPick[]; thin: boolean }> {
  const picks: FeedPick[] = [];
  const shareOf = new Map(effectiveWeights(tune.weights ?? {}).map((row) => [row.id, Math.round(row.effective)]));
  const slots = weightSlots(tune.weights ?? {}, count);
  await warm(cursor, slots.filter((slot) => slot.slots > 0).map((slot) => ({ id: slot.id, relation: null })));
  for (const slot of slots) {
    const share = shareOf.get(slot.id) ?? 0;
    for (let index = 0; index < slot.slots; index += 1) {
      const pick = await take(cursor, signal.owned, tune.skipOwned, slot.id, null, "new", cooling);
      if (!pick) break;
      pick.note = `${pick.mechanic} · ~${share}%`;
      picks.push(pick);
    }
  }
  const room = Math.max(0, count - picks.length);
  const synergySlots = Math.round((room * tune.mix) / 100);
  const synergy = [...signal.known.entries()]
    .flatMap(([id, counts]) => {
      const legs: { id: string; relation: "cause" | "benefit"; weight: number }[] = [];
      if (counts.cause > 0) legs.push({ id, relation: "benefit", weight: counts.cause });
      if (counts.benefit > 0) legs.push({ id, relation: "cause", weight: counts.benefit });
      return legs;
    })
    .sort((a, b) => b.weight - a.weight);
  const unused = shuffle(
    MECHANICS.map((item) => item.id).filter((id) => !signal.known.has(id)),
    cursor.salt
  );
  const fresh = unused.length ? unused : shuffle(MECHANICS.map((item) => item.id), cursor.salt + 3);

  let freshIndex = cursor.seen.size % fresh.length;
  const ahead = (many: number) =>
    Array.from({ length: Math.min(many, fresh.length) }, (_, step) => ({
      id: fresh[(freshIndex + step) % fresh.length],
      relation: null,
    }));
  await warm(cursor, [...synergy.slice(0, synergySlots), ...ahead(room - (synergy.length ? synergySlots : 0))]);

  for (let slot = 0; slot < synergySlots && synergy.length; slot += 1) {
    const target = synergy[slot % synergy.length];
    const pick = await take(cursor, signal.owned, tune.skipOwned, target.id, target.relation, "synergy", cooling);
    if (pick) picks.push(pick);
  }
  let misses = 0;
  while (picks.length < count && misses < fresh.length) {
    const mechanicId = fresh[freshIndex % fresh.length];
    if (!cursor.ready.has(keyOf(mechanicId, null))) await warm(cursor, ahead(Math.max(AHEAD, count - picks.length)));
    freshIndex += 1;
    const pick = await take(cursor, signal.owned, tune.skipOwned, mechanicId, null, "new", cooling);
    if (pick) {
      picks.push(pick);
      misses = 0;
    } else misses += 1;
  }
  return { picks, thin: picks.length < count };
}
