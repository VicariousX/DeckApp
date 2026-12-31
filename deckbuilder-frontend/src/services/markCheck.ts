import { checkCard, type CardCheck, type Decision, type LiveMark, type Suggestion } from "../lib/mechanics/checker/check";
import { fromScryfall } from "../lib/mechanics/checker/text";
import { fetchProxiedScryfall } from "../lib/scryfallProxy";
import { supabase } from "../lib/supabaseClient";
import type { ScryfallCard } from "../types/scryfallCard";
import { marksSaved } from "./mechanicMarkService";

export type CheckedCard = CardCheck & { id: string; name: string; scryfallId: string };
export type CheckProgress = { pages: number; ofPages: number; read: number; found: CheckedCard[] };
export type SavedCheck = { name: string; marks: number; saved_at: string };

/** Every card that has a mana value, which is every card. */
export const EVERY_CARD = "mv>=0";
/** Keeps the request address short, and the answer under the 1,000 rows Supabase returns at once. */
const CHUNK = 40;
const SAVE_AT_ONCE = 1000;

type MarkRow = { oracle_id: string; mechanic_id: string; relation: LiveMark["relation"]; source: string; status: string };
type DecisionRow = { oracle_id: string; mechanic_id: string; has: boolean };

async function known(ids: string[]): Promise<{ marks: MarkRow[]; decisions: DecisionRow[] }> {
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, n) => ids.slice(n * CHUNK, (n + 1) * CHUNK));
  const parts = await Promise.all(
    chunks.map(async (chunk) => {
      const [marks, decisions] = await Promise.all([
        supabase.from("card_mechanic_marks").select("oracle_id, mechanic_id, relation, source, status").in("oracle_id", chunk),
        supabase.from("mark_decisions").select("oracle_id, mechanic_id, has").in("oracle_id", chunk),
      ]);
      const error = marks.error ?? decisions.error;
      if (error) throw new Error(error.message);
      return { marks: marks.data as MarkRow[], decisions: decisions.data as DecisionRow[] };
    }),
  );
  return { marks: parts.flatMap((part) => part.marks), decisions: parts.flatMap((part) => part.decisions) };
}

async function checkPage(cards: ScryfallCard[]): Promise<CheckedCard[]> {
  const read = cards.flatMap((card) => {
    const words = fromScryfall(card);
    return words ? [{ card, words }] : [];
  });
  const { marks, decisions } = await known(read.map(({ words }) => words.id));
  return read.flatMap(({ card, words }) => {
    const rows = marks.filter((row) => row.oracle_id === words.id);
    const live = rows.filter((row) => row.status !== "rejected").map((row): LiveMark => ({ mark: row.mechanic_id, relation: row.relation, person: row.source !== "bot" }));
    const decided = [
      // People voted this one off, so it isn't suggested again.
      ...rows.filter((row) => row.status === "rejected").map((row): Decision => ({ card: words.id, mark: row.mechanic_id, has: false })),
      ...decisions.filter((row) => row.oracle_id === words.id).map((row): Decision => ({ card: words.id, mark: row.mechanic_id, has: row.has })),
    ];
    const result = checkCard(words, live, decided);
    return result.suggestions.length || result.people.length || result.puzzling ? [{ ...result, id: words.id, name: card.name, scryfallId: card.id }] : [];
  });
}

/**
 * Reads the cards a search finds, a page at a time, and tells what it has after each one. Changes nothing.
 * What was read stays when a page fails.
 */
export async function runCheck(query: string, onProgress: (progress: CheckProgress) => void, signal: AbortSignal): Promise<{ error: string | null }> {
  const found: CheckedCard[] = [];
  let read = 0;
  try {
    for (let page = 1, last = 1; page <= last; page += 1) {
      if (signal.aborted) break;
      const response = await fetchProxiedScryfall(`/api/scryfall?q=${encodeURIComponent(query)}&page=${page}`, { signal });
      const body = (await response.json()) as { data?: ScryfallCard[]; total_cards?: number; has_more?: boolean; error?: string; details?: string };
      if (response.status === 404) return { error: `No cards match “${query}”.` };
      if (!response.ok || !body.data) return { error: body.details ?? body.error ?? "The cards could not be loaded." };
      found.push(...(await checkPage(body.data)));
      if (signal.aborted) break;
      read += body.data.length;
      last = body.has_more ? Math.max(page + 1, Math.ceil((body.total_cards ?? 0) / 175)) : page;
      onProgress({ pages: page, ofPages: last, read, found: [...found] });
    }
    return { error: null };
  } catch (failed) {
    return { error: signal.aborted ? null : failed instanceof Error ? failed.message : "The check stopped." };
  }
}

/** Saves approved suggestions as one check, which can be undone. */
export async function saveCheck(name: string, approved: Suggestion[]): Promise<{ saved: number; error: string | null }> {
  let saved = 0;
  let error: string | null = null;
  for (let from = 0; from < approved.length && !error; from += SAVE_AT_ONCE) {
    const changes = approved.slice(from, from + SAVE_AT_ONCE).map(({ card, mark, action, relation, now, why }) => ({ card, mark, action, relation, now, reason: why }));
    const answer = await supabase.rpc("save_mark_check", { check_name: name, changes });
    if (answer.error) error = answer.error.message;
    else saved += Number(answer.data);
  }
  if (saved) marksSaved();
  return { saved, error };
}

export const checkName = () => `check-${new Date().toISOString()}`;

export async function undoCheck(name: string): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("undo_mark_check", { check_name: name });
  if (!error) marksSaved();
  return { error: error?.message ?? null };
}

export async function recentChecks(): Promise<SavedCheck[]> {
  const { data } = await supabase.rpc("recent_mark_checks");
  return (data as SavedCheck[] | null) ?? [];
}

/** Remembers that a suggestion is wrong, so it doesn't come back. */
export async function dismissSuggestion({ card, mark, action }: Suggestion): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("decide_mark", { card, mark, has: action !== "add" });
  return { error: error?.message ?? null };
}
