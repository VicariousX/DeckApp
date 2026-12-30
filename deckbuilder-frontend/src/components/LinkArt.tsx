import { useState } from "react";
import type { ComboCard } from "../lib/combos";
import { linkArtOf } from "../lib/linkArt";

/** Just the picture of a card, for rows too small for the whole card. */
export function LinkArt({ card, className }: { card: ComboCard; className?: string }) {
  const src = linkArtOf(card);
  const [failed, setFailed] = useState("");
  if (!src || failed === src) return <span className={className} aria-hidden />;
  return <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(src)} />;
}
