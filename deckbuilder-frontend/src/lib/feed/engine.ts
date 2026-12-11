import { MECHANICS, mechanicById } from "../mechanics/catalog";
import { weightSlots, effectiveWeights } from "./tune";
import type { FeedTune } from "./tune";
import { sampleMarks, type FeedSignal } from "../../services/feedService";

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
};

export function freshCursor(): FeedCursor {
  return { salt: Math.floor(Math.random() * 1_000_000) + 1, seen: new Set(), offsets: new Map() };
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

async function take(
  cursor: FeedCursor,
  owned: Set<string>,
  skipOwned: boolean,
  mechanicId: string,
  relation: "cause" | "benefit" | null,
  reason: "new" | "synergy",
  cooling: Set<string>
): Promise<FeedPick | null> {
  const key = `${mechanicId}:${relation ?? "any"}`;
  const offset = cursor.offsets.get(key) ?? Math.floor((cursor.salt % 17));
  const rows = await sampleMarks(mechanicId, relation, offset, 12);
  cursor.offsets.set(key, offset + rows.length);
  const def = mechanicById(mechanicId);
  const name = def?.name ?? mechanicId;
  for (const row of rows) {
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
  if (!rows.length) cursor.offsets.set(key, 0);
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
  for (const slot of weightSlots(tune.weights ?? {}, count)) {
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

  for (let slot = 0; slot < synergySlots && synergy.length; slot += 1) {
    const target = synergy[slot % synergy.length];
    const pick = await take(cursor, signal.owned, tune.skipOwned, target.id, target.relation, "synergy", cooling);
    if (pick) picks.push(pick);
  }
  let freshIndex = cursor.seen.size % fresh.length;
  let misses = 0;
  while (picks.length < count && misses < fresh.length) {
    const mechanicId = fresh[freshIndex % fresh.length];
    freshIndex += 1;
    const pick = await take(cursor, signal.owned, tune.skipOwned, mechanicId, null, "new", cooling);
    if (pick) {
      picks.push(pick);
      misses = 0;
    } else misses += 1;
  }
  return { picks, thin: picks.length < count };
}
