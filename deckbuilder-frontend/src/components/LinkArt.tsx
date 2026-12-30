import { useState } from "react";
import { artOnly } from "../lib/artFrame";
import type { ComboCard } from "../lib/combos";
import { scryfallCdnImage } from "../utils/scryfall";

/** Just the picture of a card, for rows too small for the whole card. */
export function LinkArt({ card, className }: { card: ComboCard; className?: string }) {
  const src = card.image ? artOnly(card.image) : card.scryfall_id ? scryfallCdnImage(card.scryfall_id, "art_crop") : "";
  const [failed, setFailed] = useState("");
  if (!src || failed === src) return <span className={className} aria-hidden />;
  return <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(src)} />;
}
