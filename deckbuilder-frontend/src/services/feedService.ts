import { MECHANICS } from "../lib/mechanics/catalog";
import { readFeedTune, type FeedTune } from "../lib/feed/tune";
import { supabase } from "../lib/supabaseClient";
import { listMarksForOracles } from "./mechanicMarkService";
import { listMyDecks } from "./deckService";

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

export function readLocalFeed(): FeedTune {
  return readLocalBundle().tune;
}

export function readLocalBundle(): FeedBundle {
  try {
    return readFeedBundle(JSON.parse(localStorage.getItem(LOCAL_KEY) || "null"));
  } catch {
    return readFeedBundle(null);
  }
}

export function writeLocalFeed(tune: FeedTune) {
  writeLocalBundle({ ...readLocalBundle(), tune });
}

export function writeLocalBundle(bundle: FeedBundle) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(storedFeed(bundle)));
  } catch {
    /* ignore */
  }
}

export async function loadFeedTune(userId: string | null): Promise<FeedTune> {
  return (await loadFeedBundle(userId)).tune;
}

export async function loadFeedBundle(userId: string | null): Promise<FeedBundle> {
  const local = readLocalBundle();
  if (!userId) return local;
  const { data, error } = await supabase
    .from("user_prefs")
    .select("card_feed")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return local;
  const remote = (data as { card_feed?: unknown }).card_feed;
  const remoteEmpty = !remote || typeof remote !== "object" || !Object.keys(remote as object).length;
  if (remoteEmpty) {
    if (bundleHasContent(local)) await saveFeedBundle(userId, local);
    return local;
  }
  const bundle = readFeedBundle(remote);
  writeLocalBundle(bundle);
  return bundle;
}

export async function saveFeedTune(userId: string | null, tune: FeedTune): Promise<boolean> {
  const current = readLocalBundle();
  return saveFeedBundle(userId, { ...current, tune });
}

export async function saveFeedBundle(userId: string | null, bundle: FeedBundle): Promise<boolean> {
  if (!userId) {
    writeLocalBundle(bundle);
    return true;
  }
  const { error } = await supabase.from("user_prefs").upsert(
    {
      user_id: userId,
      card_feed: storedFeed(bundle),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) return false;
  writeLocalBundle(bundle);
  return true;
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

export async function loadFeedSignal(userId: string | null): Promise<FeedSignal> {
  const owned = new Set<string>();
  const known = new Map<string, { cause: number; benefit: number }>();
  if (!userId) return { owned, known };
  const { decks } = await listMyDecks(userId);
  const deckIds = decks.map((deck) => deck.id);
  for (let index = 0; index < deckIds.length; index += 40) {
    const { data } = await supabase
      .from("deck_cards")
      .select("oracle_id")
      .in("deck_id", deckIds.slice(index, index + 40));
    for (const row of data ?? []) owned.add(String((row as { oracle_id: string }).oracle_id).toLowerCase());
  }
  const ids = [...owned];
  for (let index = 0; index < ids.length; index += 80) {
    const { marks } = await listMarksForOracles(ids.slice(index, index + 80));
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