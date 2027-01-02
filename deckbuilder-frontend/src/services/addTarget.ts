import { useSyncExternalStore } from "react";
import type { Collection } from "../types/collection";
import type { DeckBoard } from "../types/deck";
import type { ScryfallCard } from "../types/scryfallCard";
import { addCardToCollection, listCollectionCards, listMyCollections, removeCardFromCollection } from "./collectionService";
import { addCardFromElsewhere, fetchDeckDetail, listMyDecks, takeCardFromDeck } from "./deckService";
import { addOracleToDrawer, fetchDrawerCards, listDrawers, removeOracleFromDrawer } from "./drawerService";
import { ensureUserCardFromScryfall } from "./userCardService";

export type TargetKind = "deck" | "drawer" | "collection";
export type AddTarget = { kind: TargetKind; id: string; name: string; board?: DeckBoard };
export type TargetOption = AddTarget & { note: string; changed: number };

export const targetKey = (target: Pick<AddTarget, "kind" | "id">) => `${target.kind}:${target.id}`;

/* The locked target. It lasts until it is unlocked or the tab is closed. */

const LOCK_KEY = "deckapp.addTarget";
const lockListeners = new Set<() => void>();
type Lock = { userId: string; target: AddTarget };

function readLock(): Lock | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(LOCK_KEY) ?? "null") as Lock | null;
    return saved?.userId && saved.target?.id ? saved : null;
  } catch {
    return null;
  }
}

let lock = readLock();

export function lockTarget(userId: string, target: AddTarget | null) {
  lock = target ? { userId, target } : null;
  try {
    if (lock) sessionStorage.setItem(LOCK_KEY, JSON.stringify(lock));
    else sessionStorage.removeItem(LOCK_KEY);
  } catch {
    /* It still holds until the page reloads. */
  }
  lockListeners.forEach((listener) => listener());
}

function subscribeLock(listener: () => void) {
  lockListeners.add(listener);
  return () => void lockListeners.delete(listener);
}

export function useLockedTarget(userId: string | null): AddTarget | null {
  const held = useSyncExternalStore(subscribeLock, () => lock, () => null);
  return held && held.userId === userId ? held.target : null;
}

/* When each group was last added to, for the "recent" lists. */

const USED_KEY = "deckapp.addTarget.used";

function readUsed(): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(USED_KEY) ?? "{}") as Record<string, number>) ?? {};
  } catch {
    return {};
  }
}

export function noteTargetUsed(target: AddTarget) {
  const rows = Object.entries({ ...readUsed(), [targetKey(target)]: Date.now() });
  rows.sort((a, b) => b[1] - a[1]);
  try {
    localStorage.setItem(USED_KEY, JSON.stringify(Object.fromEntries(rows.slice(0, 60))));
  } catch {
    /* The lists fall back to when each group was last changed. */
  }
}

/** When a group was last added to from here, or changed at all. */
export function lastUsed(kind: TargetKind, row: { id: string; updated_at?: string }, used = readUsed()) {
  return Math.max(used[`${kind}:${row.id}`] ?? 0, Date.parse(row.updated_at ?? "") || 0);
}

/** Every group of the account, the most recently used or changed first. */
export async function listTargets(userId: string): Promise<{ options: TargetOption[]; error: string | null }> {
  const [decks, drawers, collections] = await Promise.all([listMyDecks(userId), listDrawers(userId), listMyCollections(userId)]);
  const used = readUsed();
  const option = (kind: TargetKind, row: { id: string; name: string; updated_at?: string }, note: string): TargetOption => ({
    kind,
    id: row.id,
    name: row.name,
    note,
    changed: lastUsed(kind, row, used),
  });
  const options = [
    ...decks.decks.map((deck) => option("deck", deck, deck.format)),
    ...drawers.drawers.map((drawer) => {
      const count = (drawer as { card_count?: number }).card_count;
      return option("drawer", drawer, count == null ? "" : `${count} card${count === 1 ? "" : "s"}`);
    }),
    ...collections.collections.map((item) => option("collection", item, item.quantity_counters ? "Counts copies" : "")),
  ].sort((a, b) => b.changed - a.changed);
  return { options, error: decks.error ?? drawers.error ?? collections.error };
}

/* What a target holds, and the changes to it. */

export type Holding = {
  /** Copies by card, or 1 where the target only knows whether a card is in it. */
  counts: Record<string, number>;
  single: boolean;
  keyOf: (card: ScryfallCard) => string;
  collection?: Collection;
};

export const oracleOf = (card: ScryfallCard) => (card.oracle_id || card.id).toLowerCase();

export async function loadHolding(target: AddTarget, userId: string): Promise<Holding> {
  const counts: Record<string, number> = {};
  if (target.kind === "collection") {
    const { collections, error } = await listMyCollections(userId);
    if (error) throw new Error(error);
    const collection = collections.find((item) => item.id === target.id);
    if (!collection) throw new Error(`${target.name} no longer exists.`);
    const held = await listCollectionCards(target.id);
    if (held.error) throw new Error(held.error);
    for (const row of held.cards) counts[row.identity.toLowerCase()] = row.quantity;
    return {
      counts,
      single: !collection.quantity_counters,
      keyOf: (card) => (collection.print_specific ? card.id : oracleOf(card)),
      collection,
    };
  }
  if (target.kind === "drawer") {
    const { cards, error } = await fetchDrawerCards(target.id, userId);
    if (error) throw new Error(error);
    for (const row of cards) counts[row.oracle_id.toLowerCase()] = 1;
    return { counts, single: true, keyOf: oracleOf };
  }
  const { detail, error } = await fetchDeckDetail(target.id);
  if (!detail) throw new Error(error ?? `${target.name} no longer exists.`);
  for (const row of detail.cards) {
    const key = row.oracle_id.toLowerCase();
    counts[key] = (counts[key] ?? 0) + row.quantity;
  }
  return { counts, single: false, keyOf: oracleOf };
}

/** Puts copies in, or takes them out when `copies` is negative. */
export async function changeTarget(
  target: AddTarget,
  holding: Holding,
  card: ScryfallCard,
  copies: number,
  userId: string
): Promise<{ error: string | null }> {
  if (target.kind === "collection") {
    if (!holding.collection) return { error: `${target.name} no longer exists.` };
    return copies > 0
      ? addCardToCollection(holding.collection, card, copies)
      : removeCardFromCollection(holding.collection, card, -copies);
  }
  if (target.kind === "drawer") {
    if (copies < 0) return removeOracleFromDrawer(target.id, oracleOf(card));
    const { card: owned, error } = await ensureUserCardFromScryfall(userId, card);
    return owned ? addOracleToDrawer(target.id, owned.oracle_id) : { error: error ?? "Could not save the card." };
  }
  if (copies < 0) return takeCardFromDeck(target.id, oracleOf(card), { board: target.board, copies: -copies });
  return addCardFromElsewhere(target.id, {
    oracle_id: oracleOf(card),
    scryfall_id: card.id,
    name: card.name,
    type_line: card.type_line ?? "",
    mana_cost: card.mana_cost ?? null,
    cmc: card.cmc ?? null,
    color_identity: card.color_identity ?? null,
    quantity: copies,
    board: target.board ?? "main",
  });
}
