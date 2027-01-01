import { supabase } from "../lib/supabaseClient";
import type { DeckCard } from "../types/deck";

export type DeckSnapshot = {
  at: string;
  label: string;
  cards: Pick<
    DeckCard,
    "oracle_id" | "scryfall_id" | "name" | "type_line" | "mana_cost" | "cmc" | "quantity" | "board"
  >[];
};

const MAX = 12;

/** What the account holds, for the decks opened since the page loaded. */
const saved = new Map<string, DeckSnapshot[]>();
/** One save at a time for each deck. */
const saving = new Map<string, Promise<void>>();

function key(deckId: string) {
  return `deckapp-history:${deckId}`;
}

/** Versions the account doesn't have yet. Everything made before history moved to the account is here too. */
function unsaved(deckId: string): DeckSnapshot[] {
  try {
    const list = JSON.parse(localStorage.getItem(key(deckId)) || "[]") as DeckSnapshot[];
    return Array.isArray(list) ? list.filter((snap) => snap && typeof snap.at === "string" && Array.isArray(snap.cards)) : [];
  } catch {
    return [];
  }
}

function setUnsaved(deckId: string, list: DeckSnapshot[]) {
  try {
    if (list.length) localStorage.setItem(key(deckId), JSON.stringify(list));
    else localStorage.removeItem(key(deckId));
  } catch {
    // A full browser store must not stop the edit this version belongs to.
  }
}

function newest(...lists: DeckSnapshot[][]) {
  const byTime = new Map(lists.flat().map((snap) => [snap.at, snap]));
  return [...byTime.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX);
}

export function loadHistory(deckId: string): DeckSnapshot[] {
  return newest(saved.get(deckId) ?? [], unsaved(deckId));
}

async function save(deckId: string) {
  const list = unsaved(deckId);
  if (!list.length) return;
  const { error } = await supabase
    .from("deck_history")
    .upsert(list.map(({ at, label, cards }) => ({ deck_id: deckId, at, label, cards })), { onConflict: "deck_id,at" });
  if (error) return;
  const sent = new Set(list.map((snap) => snap.at));
  saved.set(deckId, newest(saved.get(deckId) ?? [], list));
  setUnsaved(deckId, unsaved(deckId).filter((snap) => !sent.has(snap.at)));
}

/** What can't be saved stays in the browser, and goes along with the next version or visit. */
function saveSoon(deckId: string) {
  const run = (saving.get(deckId) ?? Promise.resolve()).then(() => save(deckId)).catch(() => {});
  saving.set(deckId, run);
  return run;
}

/** Keeps a version of the deck. Only the owner's versions go to the account. */
export function rememberDeck(deckId: string, cards: DeckCard[], label: string) {
  const snap: DeckSnapshot = {
    at: new Date().toISOString(),
    label,
    cards: cards.map((c) => ({
      oracle_id: c.oracle_id,
      scryfall_id: c.scryfall_id,
      name: c.name,
      type_line: c.type_line,
      mana_cost: c.mana_cost,
      cmc: c.cmc,
      quantity: c.quantity,
      board: c.board,
    })),
  };
  setUnsaved(deckId, newest([snap], unsaved(deckId)));
  void saveSoon(deckId);
}

/** Saves what this browser still holds, then reads the owner's versions from the account. */
export async function openHistory(deckId: string): Promise<DeckSnapshot[]> {
  await saveSoon(deckId);
  const { data, error } = await supabase
    .from("deck_history")
    .select("at, label, cards")
    .eq("deck_id", deckId)
    .order("at", { ascending: false })
    .limit(MAX);
  if (!error && data) {
    const rows = (data as DeckSnapshot[]).map((row) => ({ ...row, at: new Date(row.at).toISOString() }));
    saved.set(deckId, newest(rows, saved.get(deckId) ?? []));
  }
  return loadHistory(deckId);
}
