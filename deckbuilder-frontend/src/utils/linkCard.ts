import type { ComboCard } from "../lib/combos";
import type { DeckCard } from "../types/deck";
import { scryfallCdnImage } from "./scryfall";

/** A card of a deck, in the shape links keep. */
export function linkCardOf(card: DeckCard): ComboCard {
  return {
    id: card.scryfall_id,
    oracle_id: card.oracle_id,
    scryfall_id: card.scryfall_id,
    name: card.name,
    type_line: card.type_line,
    image: scryfallCdnImage(card.scryfall_id),
  };
}
