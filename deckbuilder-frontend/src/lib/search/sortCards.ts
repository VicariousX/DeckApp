import type { ScryfallCard } from "../../types/scryfallCard";

/** Sorts Scryfall can do itself, across every page of results. */
export const SCRYFALL_ORDER = new Set([
  "name",
  "set",
  "released",
  "rarity",
  "color",
  "usd",
  "tix",
  "eur",
  "cmc",
  "power",
  "toughness",
  "artist",
  "edhrec",
]);

function attr(card: ScryfallCard, key: string): string | number {
  switch (key) {
    case "released":
      return card.released_at ?? "";
    case "edhrec":
      return card.edhrec_rank ?? 999999;
    case "usd":
      return parseFloat(card.prices?.usd ?? "NaN");
    case "eur":
      return parseFloat(card.prices?.eur ?? "NaN");
    case "tix":
      return parseFloat(card.prices?.tix ?? "NaN");
    case "color":
    case "colors":
      return (card.colors ?? []).join("");
    case "color_identity":
      return (card.color_identity ?? []).join("");
    default: {
      const v = (card as unknown as Record<string, unknown>)[key];
      if (typeof v === "number") return v;
      if (Array.isArray(v)) return v.join(" ");
      return v == null ? "" : String(v);
    }
  }
}

export function sortCards(cards: ScryfallCard[], key: string, dir: "asc" | "desc"): ScryfallCard[] {
  return [...cards].sort((a, b) => {
    const av = attr(a, key);
    const bv = attr(b, key);
    const numeric = typeof av === "number" && !Number.isNaN(av) && typeof bv === "number" && !Number.isNaN(bv);
    const cmp = numeric
      ? (av as number) - (bv as number)
      : String(av).localeCompare(String(bv), undefined, { numeric: true });
    return dir === "desc" ? -cmp : cmp;
  });
}
