import type { Collection } from "../types/collection";
import type { DeckBoard } from "../types/deck";
import type { ScryfallCard } from "../types/scryfallCard";
import { lastUsed, oracleOf } from "./addTarget";
import { addCardToCollection, listCollectionsContainingCard, removeCardFromCollection } from "./collectionService";
import { addCardFromElsewhere, listDecksContainingOracle, takeCardFromDeck } from "./deckService";
import { addOracleToDrawer, drawersContainingOracle, removeOracleFromDrawer, setDrawerCardTier } from "./drawerService";
import { ensureUserCardFromScryfall } from "./userCardService";

/** One deck board, drawer or collection that holds a card. */
export type Place = {
  key: string;
  id: string;
  name: string;
  /** Copies in a deck or collection, the tier in a drawer. */
  amount: number;
  /** When it was last added to or changed. */
  changed: number;
} & (
  | { kind: "deck"; board: DeckBoard }
  | { kind: "drawer" }
  | { kind: "collection"; collection: Collection }
);

/** Whether the place counts copies. A drawer ranks the card, and some collections only hold it. */
export const countsCopies = (place: Place) =>
  place.kind === "deck" || (place.kind === "collection" && place.collection.quantity_counters);

/** Every place of the account that holds this card. */
export async function listPlaces(userId: string, card: ScryfallCard): Promise<{ places: Place[]; error: string | null }> {
  const oracle = oracleOf(card);
  const [decks, drawers, collections] = await Promise.all([
    listDecksContainingOracle(userId, oracle),
    drawersContainingOracle(userId, oracle),
    listCollectionsContainingCard(userId, { id: card.id, oracle_id: oracle }),
  ]);
  const places: Place[] = [
    ...decks.rows.map((row): Place => ({
      kind: "deck",
      key: `deck:${row.deck.id}:${row.board}`,
      id: row.deck.id,
      name: row.deck.name,
      board: row.board,
      amount: row.quantity,
      changed: lastUsed("deck", row.deck),
    })),
    ...drawers.memberships.map((row): Place => ({
      kind: "drawer",
      key: `drawer:${row.drawer_id}`,
      id: row.drawer_id,
      name: row.name,
      amount: row.tier,
      changed: lastUsed("drawer", { id: row.drawer_id, updated_at: row.updated_at }),
    })),
    ...collections.rows.map((row): Place => ({
      kind: "collection",
      key: `collection:${row.collection.id}`,
      id: row.collection.id,
      name: row.collection.name,
      collection: row.collection,
      amount: row.quantity,
      changed: lastUsed("collection", row.collection),
    })),
  ];
  places.sort((a, b) => a.name.localeCompare(b.name));
  return { places, error: decks.error ?? drawers.error ?? collections.error };
}

/** Moves a deck or collection by some copies. */
export async function changeCopies(place: Place, card: ScryfallCard, by: number): Promise<{ error: string | null }> {
  if (!by || place.kind === "drawer") return { error: null };
  if (place.kind === "collection") {
    return by > 0 ? addCardToCollection(place.collection, card, by) : removeCardFromCollection(place.collection, card, -by);
  }
  if (by < 0) return takeCardFromDeck(place.id, oracleOf(card), { board: place.board, copies: -by });
  return addCardFromElsewhere(place.id, {
    oracle_id: oracleOf(card),
    scryfall_id: card.id,
    name: card.name,
    type_line: card.type_line ?? "",
    mana_cost: card.mana_cost ?? null,
    cmc: card.cmc ?? null,
    color_identity: card.color_identity ?? null,
    quantity: by,
    board: place.board,
  });
}

/** Sets a card's tier in a drawer, or takes it out with null. A card that was taken out goes back in first. */
export async function setTier(
  userId: string,
  drawerId: string,
  card: ScryfallCard,
  tier: number | null
): Promise<{ error: string | null }> {
  const oracle = oracleOf(card);
  if (tier == null) return removeOracleFromDrawer(drawerId, oracle);
  const find = async () => {
    const { memberships, error } = await drawersContainingOracle(userId, oracle);
    return { row: memberships.find((item) => item.drawer_id === drawerId), error };
  };
  let found = await find();
  if (found.error) return { error: found.error };
  if (!found.row) {
    const { card: owned, error: cardError } = await ensureUserCardFromScryfall(userId, card);
    if (!owned) return { error: cardError ?? "Could not save the card." };
    const { error } = await addOracleToDrawer(drawerId, oracle);
    if (error) return { error };
    found = await find();
  }
  return found.row ? setDrawerCardTier(found.row.drawer_card_id, tier) : { error: found.error ?? "Could not save the tier." };
}

/* Two parts of the screen can change the same places: a card's own tools, and the list of places. */

const listeners = new Set<(from: object) => void>();

/** Tells the other parts of the screen that a card was saved somewhere. `from` is whoever saved it. */
export function notePlacesChanged(from: object) {
  listeners.forEach((listener) => listener(from));
}

export function onPlacesChanged(listener: (from: object) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
