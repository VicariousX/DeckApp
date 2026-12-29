import { useState } from "react";
import { useArtPreferences } from "../auth/ArtPreferencesProvider";
import { chosenArt, readFrame, startFrame } from "../lib/artFrame";
import { cardArtPublicUrl } from "../services/cardArtService";
import type { DeckCover } from "../services/deckService";
import styles from "./CoverArt.module.css";

/** A deck's cover, in the art its owner chose for the commander and at the place they moved it to. */
export function CoverArt({ cover, className }: { cover: DeckCover; className: string }) {
  const { artByOracleId } = useArtPreferences();
  const [size, setSize] = useState<{ src: string; width: number; height: number } | null>(null);
  const [failed, setFailed] = useState("");
  const art = artByOracleId.get(cover.oracleId.toLowerCase());
  const chosen = chosenArt(art, cover.scryfallId, cardArtPublicUrl);
  // A picture that won't load gives way to the deck's own printing.
  const src = failed === chosen ? chosenArt(null, cover.scryfallId, cardArtPublicUrl) : chosen;
  const { x, y, zoom } = readFrame(art?.notes, src) ?? (size?.src === src ? startFrame(size.width, size.height) : startFrame(4, 3));
  return (
    <span className={`${className} ${styles.frame}`}>
      <img
        src={src}
        alt=""
        loading="lazy"
        // A cover has no room for bare edges, so it is always filled.
        style={{ objectPosition: `${x}% ${y}%`, transformOrigin: `${x}% ${y}%`, transform: zoom > 1 ? `scale(${zoom})` : undefined }}
        onLoad={(e) => setSize({ src, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
        onError={() => setFailed(src)}
      />
    </span>
  );
}
