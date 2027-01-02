import type { ComboCard, ComboLock } from "../combos";
import { holds, isFound, type ConfirmedCombo } from "../confirmed";
import { kindOf } from "../links";
import { isSuggestion } from "../suggest";
import { waysOf } from "../ways";
import type { WebOutcome } from "./graph";

/** Of the ways to play a combo that the deck has every card for, how many are listed. */
type Standing = { held: number; listed: number; /** Everything was looked up, so what isn't listed is known not to be. */ sure: boolean };
export type Standings = ReadonlyMap<string, Standing>;

/**
 * What a link is called wherever it shows. A combo is verified by someone else's list, or potential when
 * that list was asked and doesn't have it. Plain when nobody could say. A synergy is potential until
 * the person keeps it.
 */
export type Tag = { is: "verified" | "potential" | "combo" | "synergy" | "potential-synergy"; says: string };

/** Only combos that `cards` can play have one. */
export function standingsOf(combos: ComboLock[], listed: ConfirmedCombo[], cards: ComboCard[], sure: boolean): Standings {
  const has = new Set(cards.map((card) => card.oracle_id.toLowerCase()));
  const standings = new Map<string, Standing>();
  for (const combo of combos) {
    if (kindOf(combo) !== "combo" || isSuggestion(combo.id)) continue;
    const ways = waysOf(combo).filter((way) => way.length > 1 && way.every((card) => has.has(card.oracle_id.toLowerCase())));
    if (ways.length) standings.set(combo.id, { held: ways.length, listed: ways.filter((way) => listed.some((item) => holds(way, item))).length, sure: sure || isFound(combo.id) });
  }
  return standings;
}

/** `ways` is how many sets of cards the links stand for together. */
function tagOf(combos: ComboLock[], standings: Standings, ways: number): Tag {
  const [first] = combos;
  if (isSuggestion(first.id)) return { is: "potential-synergy", says: "potential synergy" };
  if (kindOf(first) !== "combo") return { is: "synergy", says: "synergy" };
  const own = combos.flatMap((combo) => standings.get(combo.id) ?? []);
  const sum = (of: (one: Standing) => number) => Math.min(ways, own.reduce((n, one) => n + of(one), 0));
  const listed = sum((one) => one.listed);
  const count = ways > 1 ? `${ways} ` : "";
  const noun = ways > 1 ? "combos" : "combo";
  if (listed === ways) return { is: "verified", says: `${count}verified ${noun}` };
  if (listed) return { is: "combo", says: `${count}${noun}, ${listed} verified` };
  if (own.length && own.every((one) => one.sure) && sum((one) => one.held) === ways) return { is: "potential", says: `${count}potential ${noun}` };
  return { is: "combo", says: `${count}${noun}` };
}

/** One link, however many ways it can be played. Verified when every way the deck has is listed. */
export function tagOfLink(combo: ComboLock, standings: Standings): Tag {
  const own = standings.get(combo.id);
  const tag = tagOf([combo], own ? new Map([[combo.id, { ...own, held: 1, listed: own.listed === own.held ? 1 : 0 }]]) : standings, 1);
  return own && own.listed && own.listed < own.held ? { is: "combo", says: "partly verified combo" } : tag;
}

export function tagOfOutcome(outcome: WebOutcome, standings: Standings, ways = outcome.links.length): Tag {
  const combos = outcome.links.map((link) => link.combo);
  return ways === 1 ? tagOfLink(combos[0], standings) : tagOf(combos, standings, ways);
}
