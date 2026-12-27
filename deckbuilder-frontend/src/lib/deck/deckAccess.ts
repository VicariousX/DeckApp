import type { Deck } from "../../types/deck";

/** The same rule the database applies to reads: public decks are for everyone, the rest are for their owner. */
export function canViewDeck(deck: Pick<Deck, "is_public" | "user_id">, userId: string | null) {
  return deck.is_public || deck.user_id === userId;
}
