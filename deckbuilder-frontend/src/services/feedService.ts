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

export function readLocalFeed(): FeedTune {
  try {
    return readFeedTune(JSON.parse(localStorage.getItem(LOCAL_KEY) || "null"));
  } catch {
    return readFeedTune(null);
  }
}

export function writeLocalFeed(tune: FeedTune) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(tune));
  } catch {
    /* ignore */
  }
}

export async function loadFeedTune(userId: string | null): Promise<FeedTune> {
  const local = readLocalFeed();
  if (!userId) return local;
  const { data, error } = await supabase
    .from("user_prefs")
    .select("card_feed")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return local;
  const remote = (data as { card_feed?: unknown }).card_feed;
  if (!remote || typeof remote !== "object" || !Object.keys(remote as object).length) return local;
  return readFeedTune(remote);
}

export async function saveFeedTune(userId: string | null, tune: FeedTune): Promise<void> {
  writeLocalFeed(tune);
  if (!userId) return;
  await supabase.from("user_prefs").upsert(
    {
      user_id: userId,
      card_feed: tune,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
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
