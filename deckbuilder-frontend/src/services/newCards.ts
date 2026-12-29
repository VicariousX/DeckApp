import { supabase } from "../lib/supabaseClient";
import type { DeckBoard } from "../types/deck";
import { readPref, writePref } from "./userPrefs";

/**
 * Cards put into a deck from other pages, waiting for that deck to be opened.
 *
 * They live on the account, so a card added on a phone is new on the desktop too. The column is the
 * one that held the hand-picked search targets. Those are no longer used, and are left as they were.
 */
export type NewCard = { oracle: string; board: DeckBoard; name: string; quantity: number };
type Entry = { kind: "new-cards"; id: string; cards: NewCard[] };

const COLUMN = "search_targets";
const MOST = 200;

function isEntry(item: unknown): item is Entry {
  const entry = item as Partial<Entry> | null;
  return entry?.kind === "new-cards" && typeof entry.id === "string" && Array.isArray(entry.cards);
}

export function newCardsIn(value: unknown, deckId: string): NewCard[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isEntry).find((entry) => entry.id === deckId)?.cards ?? [];
}

/** The list after some copies went in, or came back out. */
export function countNewCard(value: unknown, deckId: string, card: NewCard): unknown[] {
  const list = Array.isArray(value) ? value : [];
  const cards = newCardsIn(list, deckId);
  const same = (item: NewCard) => item.oracle === card.oracle && item.board === card.board;
  const quantity = (cards.find(same)?.quantity ?? 0) + card.quantity;
  const next = cards.filter((item) => !same(item));
  if (quantity > 0) next.push({ ...card, quantity });
  return withCards(list, deckId, next.slice(-MOST));
}

function withCards(list: unknown[], deckId: string, cards: NewCard[]): unknown[] {
  const others = list.filter((item) => !isEntry(item) || item.id !== deckId);
  return cards.length ? [...others, { kind: "new-cards", id: deckId, cards }] : others;
}

/** One change to the list. Without a card, the deck's cards have been gone over. */
type Change = { userId: string; deckId: string; card?: NewCard };

/* Changes are kept in the browser until the account has them, so leaving the page right after an add loses nothing. */
const WAITING_KEY = "deckapp.newCards.waiting";

function readWaiting(): Change[] {
  try {
    const saved = JSON.parse(localStorage.getItem(WAITING_KEY) ?? "[]") as Change[];
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveWaiting() {
  try {
    if (waiting.length) localStorage.setItem(WAITING_KEY, JSON.stringify(waiting.slice(-MOST)));
    else localStorage.removeItem(WAITING_KEY);
  } catch {
    /* They still go out from here. */
  }
}

let waiting = readWaiting();
let running: Promise<void> = Promise.resolve();

function applyChange(value: unknown, { deckId, card }: Change): unknown[] {
  return card ? countNewCard(value, deckId, card) : withCards(Array.isArray(value) ? value : [], deckId, []);
}

async function flush(userId: string) {
  const mine = waiting.filter((item) => item.userId === userId);
  if (!mine.length) return;
  const read = await readPref(userId, COLUMN);
  // Without the account's copy a write could wipe it. The changes stay for the next try.
  if (!read.ok) return;
  const { error } = await writePref(userId, COLUMN, mine.reduce<unknown>(applyChange, read.value ?? []));
  if (error) return;
  waiting = waiting.filter((item) => !mine.includes(item));
  saveWaiting();
}

function send(userId: string) {
  running = running.then(() => flush(userId)).catch(() => undefined);
  return running;
}

function change(next: Change) {
  waiting.push(next);
  saveWaiting();
  return send(next.userId);
}

/** Remember copies added to a deck from another page. A negative quantity takes them back. */
export async function noteNewCard(deckId: string, card: NewCard) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (userId) await change({ userId, deckId, card: { ...card, oracle: card.oracle.toLowerCase() } });
}

export async function readNewCards(userId: string, deckId: string): Promise<NewCard[]> {
  await send(userId);
  const read = await readPref(userId, COLUMN);
  return read.ok ? newCardsIn(read.value, deckId) : [];
}

export function forgetNewCards(userId: string, deckId: string) {
  return change({ userId, deckId });
}
