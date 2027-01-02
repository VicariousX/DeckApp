import { MECHANICS } from "../lib/mechanics/catalog";
import { readFeedTune, type FeedTune } from "../lib/feed/tune";
import { supabase } from "../lib/supabaseClient";
import { listMarksForOracles } from "./mechanicMarkService";
import { listMyDecks } from "./deckService";
import { rowsForIds } from "../lib/allRows";
import { prefTurn, readPref, writePref } from "./userPrefs";

const VISIBLE = ["proposed", "accepted", "locked", "flagged"];
const LOCAL_KEY = "deckapp.cardFeed";

export type MarkSample = {
  oracle_id: string;
  mechanic_id: string;
  relation: string;
};

export type FeedSignal = {
  owned: Set<string>;
  known: Map<string, { cause: number; benefit: number }>;
};

export type ExploreProfile = {
  id: string;
  name: string;
  tune: FeedTune;
};

export type ExploreHistoryEntry = {
  oracleId: string;
  name: string;
  at: string;
};

export type MixCard = {
  oracleId: string;
  name: string;
  at: number;
};

export type MixLog = {
  seen: number;
  cards: MixCard[];
};

export const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function mixKey(activeId: string | null) {
  return activeId || "working";
}

export function coolingIds(log: MixLog | undefined, now = Date.now()) {
  const cooling = new Set<string>();
  if (!log) return cooling;
  for (const card of log.cards) {
    if (now - card.at < COOLDOWN_MS) cooling.add(card.oracleId);
  }
  return cooling;
}

export function noteMixCard(log: MixLog | undefined, oracleId: string, name: string, now = Date.now()): MixLog {
  const current = log ?? { seen: 0, cards: [] };
  const index = current.cards.findIndex((card) => card.oracleId === oracleId);
  if (index >= 0) {
    const cards = current.cards.slice();
    cards[index] = { oracleId, name, at: now };
    return { seen: current.seen, cards };
  }
  return {
    seen: current.seen + 1,
    cards: [{ oracleId, name, at: now }, ...current.cards].slice(0, 4000),
  };
}

export function releaseOldest(log: MixLog | undefined, count: number, now = Date.now()) {
  const current = log ?? { seen: 0, cards: [] };
  const oldest = current.cards
    .filter((card) => now - card.at < COOLDOWN_MS)
    .sort((a, b) => a.at - b.at)
    .slice(0, count)
    .map((card) => card.oracleId);
  if (!oldest.length) return { log: current, released: [] as string[] };
  const drop = new Set(oldest);
  return {
    released: oldest,
    log: {
      seen: current.seen,
      cards: current.cards.map((card) => (drop.has(card.oracleId) ? { ...card, at: 0 } : card)),
    },
  };
}

export type FeedBundle = {
  tune: FeedTune;
  profiles: ExploreProfile[];
  activeId: string | null;
  history: ExploreHistoryEntry[];
  logs: Record<string, MixLog>;
};

function readProfiles(value: unknown): ExploreProfile[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const profiles: ExploreProfile[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as { id?: unknown; name?: unknown; tune?: unknown };
    const id = String(row.id ?? "").trim();
    const name = String(row.name ?? "").trim().slice(0, 40);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    profiles.push({ id, name, tune: readFeedTune(row.tune) });
  }
  return profiles.slice(0, 24);
}

export function readFeedBundle(value: unknown): FeedBundle {
  const tune = readFeedTune(value);
  if (!value || typeof value !== "object") return { tune, profiles: [], activeId: null, history: [], logs: {} };
  const raw = value as { profiles?: unknown; activeProfile?: unknown; history?: unknown; logs?: unknown };
  const profiles = readProfiles(raw.profiles);
  const activeId = typeof raw.activeProfile === "string" && profiles.some((profile) => profile.id === raw.activeProfile)
    ? raw.activeProfile
    : null;
  return { tune, profiles, activeId, history: readHistory(raw.history), logs: readLogs(raw.logs) };
}

function readLogs(value: unknown): Record<string, MixLog> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const logs: Record<string, MixLog> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!key || !raw || typeof raw !== "object") continue;
    const row = raw as { seen?: unknown; cards?: unknown };
    const cards: MixCard[] = [];
    const seenIds = new Set<string>();
    if (Array.isArray(row.cards)) {
      for (const item of row.cards) {
        if (!item || typeof item !== "object") continue;
        const card = item as { oracleId?: unknown; name?: unknown; at?: unknown };
        const oracleId = String(card.oracleId ?? "").trim().toLowerCase();
        if (!oracleId || seenIds.has(oracleId)) continue;
        seenIds.add(oracleId);
        cards.push({
          oracleId,
          name: String(card.name ?? "").trim() || oracleId,
          at: Number(card.at) || 0,
        });
        if (cards.length >= 4000) break;
      }
    }
    const seen = Number(row.seen);
    logs[key] = { seen: Number.isFinite(seen) ? Math.max(cards.length, Math.round(seen)) : cards.length, cards };
  }
  return logs;
}

function readHistory(value: unknown): ExploreHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const history: ExploreHistoryEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as { oracleId?: unknown; name?: unknown; at?: unknown };
    const oracleId = String(row.oracleId ?? "").trim().toLowerCase();
    const name = String(row.name ?? "").trim();
    if (!oracleId || !name || seen.has(oracleId)) continue;
    seen.add(oracleId);
    history.push({ oracleId, name, at: String(row.at ?? "") });
    if (history.length >= 200) break;
  }
  return history;
}

function storedFeed(bundle: FeedBundle) {
  return {
    ...bundle.tune,
    profiles: bundle.profiles,
    activeProfile: bundle.activeId,
    history: bundle.history,
    logs: bundle.logs,
  };
}

export function readLocalBundle(): FeedBundle {
  try {
    return readFeedBundle(JSON.parse(localStorage.getItem(LOCAL_KEY) || "null"));
  } catch {
    return readFeedBundle(null);
  }
}

export function writeLocalBundle(bundle: FeedBundle) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(storedFeed(bundle)));
  } catch {
    /* ignore */
  }
}

const COLUMN = "card_feed";
/** Accounts whose saved feed has been read. Until then, a save has to read it first. */
const readFor = new Set<string>();

const isEmpty = (value: unknown) => !value || typeof value !== "object" || !Object.keys(value).length;

export async function loadFeedBundle(userId: string | null): Promise<FeedBundle> {
  const local = readLocalBundle();
  if (!userId) return local;
  const read = await readPref(userId, COLUMN);
  if (!read.ok) {
    readFor.delete(userId);
    return local;
  }
  readFor.add(userId);
  if (isEmpty(read.value)) {
    if (bundleHasContent(local)) await saveFeedBundle(userId, local);
    return local;
  }
  const bundle = readFeedBundle(read.value);
  writeLocalBundle(bundle);
  return bundle;
}

/**
 * Saves the feed. When the account could not be read at first, this browser's copy can be an old
 * one, so it is joined with the account's instead of replacing it. `joined` is then what was saved.
 */
export async function saveFeedBundle(userId: string | null, bundle: FeedBundle): Promise<{ ok: boolean; joined?: FeedBundle }> {
  if (!userId) {
    writeLocalBundle(bundle);
    return { ok: true };
  }
  return prefTurn(userId, COLUMN, async () => {
    let joined: FeedBundle | undefined;
    if (!readFor.has(userId)) {
      const read = await readPref(userId, COLUMN);
      if (!read.ok) return { ok: false };
      if (!isEmpty(read.value)) joined = joinBundles(readFeedBundle(read.value), bundle);
    }
    const next = joined ?? bundle;
    if ((await writePref(userId, COLUMN, storedFeed(next))).error) return { ok: false };
    readFor.add(userId);
    writeLocalBundle(next);
    return { ok: true, joined };
  });
}

/** Everything either copy has. What was just done here wins where they differ. */
export function joinBundles(account: FeedBundle, here: FeedBundle): FeedBundle {
  const profileIds = new Set(here.profiles.map((profile) => profile.id));
  const logs: Record<string, MixLog> = { ...account.logs };
  for (const [key, log] of Object.entries(here.logs)) {
    const other = account.logs[key];
    if (!other) {
      logs[key] = log;
      continue;
    }
    const cards = new Map(other.cards.map((card) => [card.oracleId, card]));
    for (const card of log.cards) if (card.at >= (cards.get(card.oracleId)?.at ?? 0)) cards.set(card.oracleId, card);
    logs[key] = {
      seen: Math.max(log.seen, other.seen, cards.size),
      cards: [...cards.values()].sort((a, b) => b.at - a.at).slice(0, 4000),
    };
  }
  return {
    tune: here.tune,
    profiles: [...here.profiles, ...account.profiles.filter((profile) => !profileIds.has(profile.id))].slice(0, 24),
    activeId: here.activeId,
    history: readHistory([...here.history, ...account.history].sort((a, b) => b.at.localeCompare(a.at))),
    logs,
  };
}

function bundleHasContent(bundle: FeedBundle) {
  return (
    bundle.profiles.length > 0 ||
    bundle.history.length > 0 ||
    Object.values(bundle.logs).some((log) => log.seen > 0 || log.cards.length > 0) ||
    bundle.tune.colors.length > 0 ||
    Object.keys(bundle.tune.weights).length > 0 ||
    bundle.tune.mix !== 45 ||
    bundle.tune.skipOwned === false ||
    bundle.tune.commander === false
  );
}

function chunks<T>(list: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < list.length; index += size) groups.push(list.slice(index, index + size));
  return groups;
}

export async function loadFeedSignal(userId: string | null): Promise<FeedSignal> {
  const owned = new Set<string>();
  const known = new Map<string, { cause: number; benefit: number }>();
  if (!userId) return { owned, known };
  const { decks } = await listMyDecks(userId);
  const deckIds = decks.map((deck) => deck.id);
  const { rows } = await rowsForIds<{ oracle_id: string }>(deckIds, (ids, from, to) =>
    supabase.from("deck_cards").select("oracle_id").in("deck_id", ids).order("id").range(from, to)
  );
  for (const row of rows) owned.add(String(row.oracle_id).toLowerCase());
  const found = await Promise.all(chunks([...owned], 80).map((group) => listMarksForOracles(group)));
  for (const { marks } of found) {
    for (const mark of marks) {
      if (!MECHANICS.some((item) => item.id === mark.mechanic_id)) continue;
      const slot = known.get(mark.mechanic_id) ?? { cause: 0, benefit: 0 };
      if (mark.relation !== "benefit") slot.cause += 1;
      if (mark.relation !== "cause") slot.benefit += 1;
      known.set(mark.mechanic_id, slot);
    }
  }
  return { owned, known };
}

export async function sampleMarks(
  mechanicId: string,
  relation: "cause" | "benefit" | null,
  offset: number,
  limit: number
): Promise<MarkSample[]> {
  let query = supabase
    .from("card_mechanic_marks")
    .select("oracle_id, mechanic_id, relation")
    .eq("mechanic_id", mechanicId)
    .in("status", VISIBLE)
    .range(offset, offset + limit - 1);
  if (relation === "cause") query = query.in("relation", ["cause", "both"]);
  if (relation === "benefit") query = query.in("relation", ["benefit", "both"]);
  const { data, error } = await query;
  if (error || !data) return [];
  return data as MarkSample[];
}
