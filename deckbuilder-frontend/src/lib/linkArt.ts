import { scryfallCdnImage } from "../utils/scryfall";
import { artOnly } from "./artFrame";
import type { ComboCard } from "./combos";

export const linkArtOf = (card: ComboCard): string =>
  card.image ? artOnly(card.image) : card.scryfall_id ? scryfallCdnImage(card.scryfall_id, "art_crop") : "";
