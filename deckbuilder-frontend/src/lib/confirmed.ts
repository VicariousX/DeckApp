import type { ComboCard, ComboLock, ComboOutcome } from "./combos";
import { addPayoffs, kindOf, payoffKey, payoffsOf } from "./links";
import { shortName } from "./web/graph";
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
export const holds = (way: ComboCard[], found: ConfirmedCombo) => {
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
        name: resultsOf(about)[0],
        kind: "combo",
        outcome: about.outcome,
        payoffs: missingPayoffs({ name: resultsOf(about)[0] }, about),
        ...wordingOf(about),
        columns: about.cards.map((id) => ({ id: `${PREFIX}${about.id}:${id}`, label: "", face: 0, cards: [byId.get(id)!] })),
        updated_at: "",
      },
    }));
}

/** The listed wording, as a combo keeps it. Its steps refer to each other by number. */
export function wordingOf(about: ConfirmedCombo): Pick<ComboLock, "steps" | "stepsFrom"> {
  const before = [...linesOf(about.before), ...(about.mana ? [`Mana: ${about.mana}.`] : []), ...about.also.map((part) => `Also uses: ${part}.`)];
  return {
    steps: [...(before.length ? [`Before you start: ${before.join(" ")}`] : []), ...linesOf(about.steps).map((line, i) => `${i + 1}. ${line}`)].join("\n"),
    stepsFrom: { id: about.id, url: about.url },
  };
}

export const linesOf = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** Takes the listed wording. What the person wrote for each card stays, and their steps can be brought back. */
export function takeWording(combo: ComboLock, about: ConfirmedCombo): ComboLock {
  const next: ComboLock = { ...combo, ...wordingOf(about) };
  if (!combo.stepsFrom && combo.steps?.trim()) next.stepsBefore = combo.steps;
  delete next.stepsKept;
  return next;
}

/** What the person typed. Listed wording they changed is still based on the source, so its credit stays. */
export function editWording(combo: ComboLock, steps: string): ComboLock {
  if (!combo.stepsFrom || !steps) return ownWording(combo, steps);
  return { ...combo, steps, stepsFrom: { ...combo.stepsFrom, edited: true } };
}

function ownWording(combo: ComboLock, steps: string): ComboLock {
  const next: ComboLock = { ...combo, steps };
  delete next.stepsFrom;
  delete next.stepsBefore;
  return next;
}

/** Their own words again, and the listed ones aren't offered any more. */
export const keepWording = (combo: ComboLock, about: ConfirmedCombo): ComboLock => ({ ...ownWording(combo, combo.stepsFrom ? combo.stepsBefore ?? "" : combo.steps ?? ""), stepsKept: about.id });

const wordsOf = (text: string) => payoffKey(text).split(/[^a-z0-9]+/).filter(Boolean);
/** "Infinite mana" already says "Infinite green mana". */
const covers = (text: string, listed: string) => wordsOf(text).every((word) => wordsOf(listed).includes(word));

/** What it gives, less what another result already says: "Infinite lifegain" covers "Infinite lifegain triggers". */
export const resultsOf = (about: ConfirmedCombo): string[] =>
  about.makes.filter((text, i) => !about.makes.some((other, j) => i !== j && covers(other, text) && (j < i || !covers(text, other))));

/** What the listed combo gives that this one doesn't say. */
export function missingPayoffs(combo: Pick<ComboLock, "name" | "payoffs">, about: ConfirmedCombo): string[] {
  const said = [combo.name, ...(combo.payoffs ?? [])].filter((text) => wordsOf(text).length > 1);
  return resultsOf(about).filter((listed) => !said.some((text) => covers(text, listed)));
}

export const takePayoffs = (combo: ComboLock, about: ConfirmedCombo): ComboLock => ({ ...combo, payoffs: addPayoffs(payoffsOf(combo), missingPayoffs(combo, about), combo.name) });

/**
 * What the listed wording says that the person's doesn't: a part it leaves out, what is needed first, or
 * what repeats. This is about what is covered. Which one reads better is for the person to say.
 */
export function gapsIn(combo: ComboLock, about: ConfirmedCombo): string[] {
  const steps = combo.steps ?? "";
  const all = [steps, ...combo.columns.map((part) => part.note ?? "")].join("\n").toLowerCase();
  const gaps = combo.columns
    .filter((part) => part.cards.length > 0 && !part.note?.trim() && part.cards.some((card) => about.cards.includes(card.oracle_id.toLowerCase())))
    .filter((part) => !part.cards.some((card) => all.includes(shortName(card.name).toLowerCase())))
    .map((part) => `what ${part.cards.map((card) => shortName(card.name)).join(" or ")} does`);
  if ((about.before || about.mana) && !/\b(needs?|before|starts?|starting|first|already|have|requires?)\b/.test(all)) gaps.push("what you need before you start");
  if (about.outcome === "repeat" && !/\b(repeats?|again|loops?|infinite(ly)?|over and over|as (many|much|often))\b/.test(all)) gaps.push("what repeats");
  return gaps;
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
