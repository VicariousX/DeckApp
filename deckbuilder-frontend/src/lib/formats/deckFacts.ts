import type { ScryfallCard } from "../../types/scryfallCard";
import type { CardLegality } from "./checkLegality";

/** What the legality check needs to know about each card, by oracle id. */
export function legalityFacts(cards: ScryfallCard[]): Record<string, CardLegality> {
  const out: Record<string, CardLegality> = {};
  for (const card of cards) {
    const oracle = (card.oracle_id || card.id || "").toLowerCase();
    if (!oracle) continue;
    out[oracle] = {
      legalities: card.legalities,
      color_identity: card.color_identity,
      type_line: card.type_line,
      cmc: card.cmc,
      usd: card.prices?.usd ? Number(card.prices.usd) : null,
      edhrec_rank: card.edhrec_rank,
    };
  }
  return out;
}
