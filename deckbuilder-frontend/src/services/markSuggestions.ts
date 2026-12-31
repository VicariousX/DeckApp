import type { Agency } from "../lib/mechanics/catalog";
import { fromScryfall, type CheckCard } from "../lib/mechanics/checker/text";
import { rememberCards } from "../lib/scryfallApi";
import { fetchProxiedScryfall } from "../lib/scryfallProxy";
import { supabase } from "../lib/supabaseClient";
import type { ScryfallCard } from "../types/scryfallCard";
import { marksSaved, type MarkStatus } from "./mechanicMarkService";

export type Vote = { mark_id: string; user_id: string; kind: "endorse" | "flag" };
/** A mark waiting for votes: one somebody added, or one already on the card that somebody flagged. */
export type SuggestedMark = {
  id: string;
  oracle_id: string;
  mechanic_id: string;
  relation: Agency;
  status: MarkStatus;
  source: string;
  proposed_by: string | null;
  locked_by: string | null;
  votes: Vote[];
};
export type SuggestedCard = CheckCard & { scryfallId: string };

/** The most shown at once. The oldest come first, so the rest follow as these are settled. */
export const MOST = 100;
const WAITING: MarkStatus[] = ["proposed", "flagged"];
/** Keeps the request addresses short. */
const CHUNK = 20;

const chunks = <T,>(list: T[]) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, n) => list.slice(n * CHUNK, (n + 1) * CHUNK));

/** How many wait, up to MOST. */
export async function countSuggestions(): Promise<number> {
  const { data } = await supabase.from("card_mechanic_marks").select("id").in("status", WAITING).limit(MOST);
  return data?.length ?? 0;
}

export async function listSuggestions(): Promise<{ marks: SuggestedMark[]; error: string | null }> {
  const { data, error } = await supabase
    .from("card_mechanic_marks")
    .select("id, oracle_id, mechanic_id, relation, status, source, proposed_by, locked_by")
    .in("status", WAITING)
    .order("created_at")
    .order("id")
    .limit(MOST);
  if (error) return { marks: [], error: error.message };
  const rows = data as Omit<SuggestedMark, "votes">[];
  const parts = await Promise.all(
    chunks(rows.map((row) => row.id)).map((ids) => supabase.from("card_mechanic_votes").select("mark_id, user_id, kind").in("mark_id", ids).order("created_at")),
  );
  const failed = parts.find((part) => part.error)?.error;
  if (failed) return { marks: [], error: failed.message };
  const votes = parts.flatMap((part) => part.data as Vote[]);
  return { marks: rows.map((row) => ({ ...row, votes: votes.filter((vote) => vote.mark_id === row.id) })), error: null };
}

/** The cards, by oracle id. */
export async function suggestedCards(ids: string[]): Promise<{ cards: SuggestedCard[]; error: string | null }> {
  try {
    const pages = await Promise.all(
      chunks([...new Set(ids)]).map(async (part) => {
        const response = await fetchProxiedScryfall(`/api/scryfall?q=${encodeURIComponent(part.map((id) => `oracleid:${id}`).join(" or "))}`);
        const body = (await response.json()) as { data?: ScryfallCard[]; error?: string; details?: string };
        if (response.status === 404) return [];
        if (!response.ok || !body.data) throw new Error(body.details ?? body.error ?? "The cards could not be loaded.");
        rememberCards(body.data);
        return body.data;
      }),
    );
    return {
      cards: pages.flat().flatMap((card) => {
        const words = fromScryfall(card);
        return words ? [{ ...words, scryfallId: card.id }] : [];
      }),
      error: null,
    };
  } catch (failed) {
    return { cards: [], error: failed instanceof Error ? failed.message : "The cards could not be loaded." };
  }
}

/**
 * Where the votes stand, counted as the database does (tally_mark_votes in 20270105_mark_suggestions.sql):
 * whoever raised it doesn't count.
 */
export function tally({ source, locked_by, proposed_by, votes }: SuggestedMark) {
  const standing = source === "bot" || locked_by !== null;
  const raisedBy = standing ? (votes.find((vote) => vote.kind === "flag")?.user_id ?? null) : proposed_by;
  const yes = votes.filter((vote) => vote.kind === "endorse" && (standing || vote.user_id !== proposed_by)).length;
  const no = votes.filter((vote) => vote.kind === "flag").length - (standing && raisedBy ? 1 : 0);
  return { standing, raisedBy, yes, no };
}

export async function takeBackVote(userId: string, markId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from("card_mechanic_votes").delete().eq("mark_id", markId).eq("user_id", userId);
  if (!error) marksSaved();
  return { error: error?.message ?? null };
}

/** The owner's answer, which stands whatever the votes say. */
export async function decideSuggestion(ownerId: string, markId: string, fits: boolean): Promise<{ error: string | null }> {
  return write(markId, { status: fits ? "locked" : "rejected", locked_by: ownerId });
}

export async function reopenSuggestion({ id, status, locked_by }: SuggestedMark): Promise<{ error: string | null }> {
  return write(id, { status, locked_by });
}

async function write(id: string, now: Pick<SuggestedMark, "status" | "locked_by">): Promise<{ error: string | null }> {
  const { error } = await supabase.from("card_mechanic_marks").update({ ...now, updated_at: new Date().toISOString() }).eq("id", id);
  if (!error) marksSaved();
  return { error: error?.message ?? null };
}

export async function loadVotesNeeded(): Promise<number> {
  const { data } = await supabase.from("mark_settings").select("votes_needed").maybeSingle();
  return (data as { votes_needed: number } | null)?.votes_needed ?? 1;
}

export async function saveVotesNeeded(votes: number): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("set_votes_needed", { votes });
  return { error: error?.message ?? null };
}
