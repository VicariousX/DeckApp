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

export type FeedBundle = {
  tune: FeedTune;
  profiles: ExploreProfile[];
  activeId: string | null;
  history: ExploreHistoryEntry[];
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
  if (!value || typeof value !== "object") return { tune, profiles: [], activeId: null, history: [] };
  const raw = value as { profiles?: unknown; activeProfile?: unknown; history?: unknown };
  const profiles = readProfiles(raw.profiles);
  const activeId = typeof raw.activeProfile === "string" && profiles.some((profile) => profile.id === raw.activeProfile)
    ? raw.activeProfile
    : null;
  return { tune, profiles, activeId, history: readHistory(raw.history) };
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