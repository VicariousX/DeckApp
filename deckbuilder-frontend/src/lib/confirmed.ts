import type { ComboCard, ComboLock, ComboOutcome } from "./combos";
import { kindOf } from "./links";
import { waysOf } from "./ways";

/**
 * Combos that Commander Spellbook lists for cards someone already has together. The server drops every
 * combo with a card that wasn't asked about, so nothing here can name a card to add.
 */
export type ConfirmedCombo = {
  id: string;
  /** Oracle ids. */
  cards: string[];
  /** What it gives, the main thing first. */
  makes: string[];
  outcome: ComboOutcome;
  /** One step a line. */
  steps: string;
  /** What has to be true before it starts. */
  before: string;
  mana: string;
  /** Parts any fitting card can play. */
  also: string[];
  url: string;
};

export type FoundCombo = { combo: ComboLock; about: ConfirmedCombo };

const PREFIX = "found:";
export const isFound = (linkId: string) => linkId.startsWith(PREFIX);

const lower = (cards: ComboCard[]) => new Set(cards.map((card) => card.oracle_id.toLowerCase()));
const holds = (way: ComboCard[], found: ConfirmedCombo) => {
  const ids = lower(way);
  return found.cards.every((id) => ids.has(id));
};

/** The confirmed combos as links, without the ones the person made themselves. */
export function foundIn(confirmed: ConfirmedCombo[], cards: ComboCard[], mine: ComboLock[]): FoundCombo[] {
  const byId = new Map(cards.map((card) => [card.oracle_id.toLowerCase(), card]));
  const own = mine.filter((combo) => kindOf(combo) === "combo").flatMap(waysOf);
  return confirmed
    .filter((about) => about.cards.every((id) => byId.has(id)) && !own.some((way) => holds(way, about)))
    .map((about) => ({
      about,
      combo: {
        id: PREFIX + about.id,
        name: about.makes[0],
        kind: "combo",
        outcome: about.outcome,
        columns: about.cards.map((id) => ({ id: `${PREFIX}${about.id}:${id}`, label: "", face: 0, cards: [byId.get(id)!] })),
        updated_at: "",
      },
    }));
}

export type Verdict = {
  /** Of the ways to play it, how many are listed. */
  listed: number;
  ways: number;
  /** The listed combo that uses the most of its cards. */
  about?: ConfirmedCombo;
  /** Cards of that way which the listed combo does without. */
  spare: ComboCard[];
};

/** What the list says about someone's own combo. Not being listed doesn't make it wrong. */
export function verdictOn(combo: ComboLock, confirmed: ConfirmedCombo[]): Verdict {
  const ways = waysOf(combo);
  let best: { way: ComboCard[]; about: ConfirmedCombo } | undefined;
  let listed = 0;
  for (const way of ways) {
    // The one closest to what the person has, so a card is only called spare if no listed combo uses it.
    const about = confirmed.filter((item) => holds(way, item)).sort((a, b) => b.cards.length - a.cards.length)[0];
    if (!about) continue;
    listed += 1;
    best ??= { way, about };
  }
  return { listed, ways: ways.length, about: best?.about, spare: best ? best.way.filter((card) => !best!.about.cards.includes(card.oracle_id.toLowerCase())) : [] };
}
