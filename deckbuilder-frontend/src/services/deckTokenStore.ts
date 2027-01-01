import type { DeckToken } from "../lib/deck/deckTokens";
import { supabase } from "../lib/supabaseClient";

const STORE = "deckapp.deckTokens.";

/** Tokens as the account last gave or took them. A deck is missing until the account has answered. */
const account = new Map<string, DeckToken[]>();
const saving = new Map<string, Promise<void>>();

function clean(raw: unknown): DeckToken[] {
  if (!Array.isArray(raw)) return [];
  return (raw as DeckToken[]).filter((t) => t && typeof t.id === "string" && Array.isArray(t.sources));
}

/** Tokens the account doesn't have yet, or null. Visitors and older versions of the app leave theirs here. */
function unsaved(deckId: string): DeckToken[] | null {
  try {
    const raw = localStorage.getItem(STORE + deckId);
    return raw ? clean(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function setUnsaved(deckId: string, tokens: DeckToken[] | null) {
  try {
    if (tokens) localStorage.setItem(STORE + deckId, JSON.stringify(tokens));
    else localStorage.removeItem(STORE + deckId);
  } catch {
    /* ignore */
  }
}

export function loadDeckTokens(deckId: string): DeckToken[] {
  return unsaved(deckId) ?? account.get(deckId) ?? [];
}

async function save(deckId: string) {
  if (!account.has(deckId)) {
    const { data, error } = await supabase.from("deck_extras").select("tokens").eq("deck_id", deckId);
    if (error) return;
    const held = clean((data as { tokens: unknown }[])[0]?.tokens);
    account.set(deckId, held);
    // Tokens kept here before the account was read are added to it, so that neither side is lost.
    const mine = unsaved(deckId);
    if (mine) {
      const ids = new Set(mine.map((token) => token.id));
      setUnsaved(deckId, [...mine, ...held.filter((token) => !ids.has(token.id))]);
    }
  }
  const mine = unsaved(deckId);
  if (!mine) return;
  const { error } = await supabase.from("deck_extras").upsert({ deck_id: deckId, tokens: mine }, { onConflict: "deck_id" });
  if (error) return;
  account.set(deckId, mine);
  // A change made while this was being sent waits for the next save.
  if (JSON.stringify(unsaved(deckId)) === JSON.stringify(mine)) setUnsaved(deckId, null);
}

/** One at a time for each deck, so that the newest list is the one that stays. */
function saveSoon(deckId: string) {
  const run = (saving.get(deckId) ?? Promise.resolve()).then(() => save(deckId)).catch(() => {});
  saving.set(deckId, run);
  return run;
}

/** Keeps a deck's tokens. Only its owner's go to the account. */
export function saveDeckTokens(deckId: string, tokens: DeckToken[], owner: boolean): void {
  setUnsaved(deckId, tokens);
  if (owner) void saveSoon(deckId);
}

/** The owner's tokens from the account, joined with any this browser still holds. */
export async function openDeckTokens(deckId: string): Promise<DeckToken[]> {
  account.delete(deckId);
  await saveSoon(deckId);
  return loadDeckTokens(deckId);
}

/** For pages that only show them, where the person may not own the deck. */
export async function readDeckTokens(deckId: string): Promise<DeckToken[]> {
  if (unsaved(deckId) || account.has(deckId)) return loadDeckTokens(deckId);
  const { data } = await supabase.from("deck_extras").select("tokens").eq("deck_id", deckId);
  return clean((data as { tokens: unknown }[] | null)?.[0]?.tokens);
}
