import { mechanicById } from "../mechanics/catalog";

/** A mechanic id from the catalog. */
export type SynergyTagId = string;

export function mechanicLabel(id: string): string {
  return mechanicById(id)?.name ?? id;
}

/**
 * Guesses for cards nobody has marked yet, written with the catalog's own ids.
 * A card with accepted marks uses those and none of these.
 */
const RULES: { id: SynergyTagId; test: (t: string, kw: string) => boolean }[] = [
  {
    id: "treasure",
    test: (t) => /treasure token|create[^\n.]{0,40}treasure/i.test(t),
  },
  {
    id: "tokens",
    test: (t) =>
      /create[s]?\s+(?:a|an|two|three|x|\d+)[^\n.]{0,50}token/i.test(t) ||
      /tokens? you control/i.test(t),
  },
  {
    id: "plus1",
    test: (t) =>
      /\+1\/\+1 counter/i.test(t),
  },
  {
    id: "proliferate",
    test: (t) => /proliferate/i.test(t),
  },
  {
    id: "sacrifice",
    test: (t) => /sacrifice (a|another|it|this|target)/i.test(t),
  },
  {
    id: "aristocrats",
    test: (t) =>
      /whenever .+ dies/i.test(t) ||
      /when .+ dies/i.test(t) ||
      /creature dying/i.test(t),
  },
  {
    id: "gy-recur",
    test: (t) =>
      /from (a |your |an opponent.s )?graveyard/i.test(t) ||
      /mill |cards? into.+graveyard|return .+ from.+graveyard/i.test(t),
  },
  {
    id: "etb",
    test: (t) =>
      /enters( the battlefield)?/i.test(t) || /when .+ enters/i.test(t),
  },
  {
    id: "flicker",
    test: (t) =>
      /exile .+ then return/i.test(t) ||
      /blink/i.test(t) ||
      /phase out/i.test(t),
  },
  {
    id: "draw",
    test: (t) => /draw (a|two|three|x|\d+) cards?/i.test(t),
  },
  {
    id: "ramp",
    test: (t) =>
      /search your library for[^\n.]{0,40}land/i.test(t) ||
      /add \{[wubrgc0-9]/i.test(t) ||
      /you may play an additional land/i.test(t),
  },
  {
    id: "lifegain",
    test: (t) => /gain (a|\d+|x|life)/i.test(t) || /you gain life/i.test(t),
  },
  {
    id: "direct-damage",
    test: (t) => /deals? \d+ damage|deal damage/i.test(t),
  },
  {
    id: "artifacts-matter",
    test: (t, kw) =>
      /artifact/i.test(t) || /\bartifacts?\b/i.test(kw),
  },
  {
    id: "enchantress",
    test: (t) => /enchantment/i.test(t),
  },
  {
    id: "spellslinger",
    test: (t) =>
      /instant or sorcery|cast (an? )?(instant|sorcery)/i.test(t),
  },
];

export type SynergyCard = {
  key: string;
  name: string;
  oracle: string;
  keywords?: string[];
  image?: string;
};

export type TaggedCard = SynergyCard & { tags: SynergyTagId[] };

export type CommunityMark = {
  key: string;
  mechanic: string;
  relation: "cause" | "benefit" | "both";
  /** It only does this to itself. */
  gives?: "itself";
  /** It only waits for this from one creature type, by name, or from opponents. */
  watches?: string;
};

/** Each card with its mechanics: the accepted marks, or a guess from its text if it has none. */
export function tagCards(cards: SynergyCard[], community: CommunityMark[] = []): TaggedCard[] {
  const marked = new Map<string, Set<SynergyTagId>>();
  for (const mark of community) {
    const list = marked.get(mark.key) ?? new Set();
    list.add(mark.mechanic);
    marked.set(mark.key, list);
  }
  return cards.map((card) => {
    const marks = marked.get(card.key);
    if (marks) return { ...card, tags: [...marks] };
    const kw = (card.keywords ?? []).join(" ");
    return { ...card, tags: RULES.filter((rule) => rule.test(card.oracle, kw)).map((rule) => rule.id) };
  });
}
