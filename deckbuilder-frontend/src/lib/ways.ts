import { choicesOf, pairKey, type ComboCard, type ComboLock } from "./combos";

/**
 * Cards that replace each other don't always work with the same others, so a link can hold pairs
 * that don't go together. A way is one choice from every part, and all of its cards do. A choice is
 * mostly one card, and sometimes a few that are only enough together.
 */

export type Works = (a: string, b: string) => boolean;

const ENOUGH = 500;

/** Whether two cards from different parts go together. Until someone says otherwise, all do. */
export function worksIn(combo: ComboLock): Works {
  if (!combo.links) return () => true;
  const pairs = new Set(combo.links.map((link) => pairKey(link.a, link.b)));
  for (const { together = [] } of combo.columns) for (const ids of together) for (const a of ids) for (const b of ids) pairs.add(pairKey(a, b));
  return (a, b) => a.toLowerCase() === b.toLowerCase() || pairs.has(pairKey(a, b));
}

const partsOf = (combo: ComboLock) => combo.columns.filter((column) => column.cards.length > 0);

/** There is only something to say about pairs when a part can be filled in more than one way. */
export const hasSwaps = (combo: ComboLock) => partsOf(combo).length > 1 && partsOf(combo).some((part) => choicesOf(part).length > 1);

/** Every way through the parts, in reading order. A link with very many stops at 500. */
export function waysOf(combo: ComboLock): ComboCard[][] {
  const parts = partsOf(combo).map(choicesOf);
  const works = worksIn(combo);
  const ways: ComboCard[][] = [];
  const walk = (at: number, way: ComboCard[]) => {
    if (ways.length >= ENOUGH) return;
    if (at === parts.length) {
      if (way.length) ways.push(way);
      return;
    }
    for (const choice of parts[at]) if (choice.every((card) => way.every((other) => works(other.oracle_id, card.oracle_id)))) walk(at + 1, [...way, ...choice]);
  };
  walk(0, []);
  return ways;
}

export const allWays = (combo: ComboLock) => (partsOf(combo).length ? partsOf(combo).reduce((n, part) => n * choicesOf(part).length, 1) : 0);

/** The most parts these hands can fill with choices that all go together, as part indexes. */
export function mostParts(hands: string[][][], works: Works): Set<number> {
  let best: number[] = [];
  const full = hands.filter((hand) => hand.length).length;
  const walk = (at: number, cards: string[], filled: number[]) => {
    if (filled.length > best.length) best = filled;
    if (at === hands.length || best.length === full || filled.length + hands.length - at <= best.length) return;
    for (const choice of hands[at]) if (choice.every((card) => cards.every((other) => works(other, card)))) walk(at + 1, [...cards, ...choice], [...filled, at]);
    walk(at + 1, cards, filled);
  };
  walk(0, [], []);
  return new Set(best);
}

/** The pairs among these cards that don't go together. */
export function clashesIn(cards: ComboCard[], works: Works): [ComboCard, ComboCard][] {
  return cards.flatMap((a, i) => cards.slice(i + 1).flatMap((b) => (works(a.oracle_id, b.oracle_id) ? [] : [[a, b] as [ComboCard, ComboCard]])));
}

const isCard = (id: string) => (card: ComboCard) => card.oracle_id.toLowerCase() === id.toLowerCase();

/** The cards of the other parts, each once: the ones this card could be played with. */
export function partnersIn(combo: ComboLock, oracle: string): ComboCard[] {
  const others = partsOf(combo).filter((part) => !part.cards.some(isCard(oracle))).flatMap((part) => part.cards);
  return others.filter((card, i) => others.findIndex(isCard(card.oracle_id)) === i);
}

/** The ones it doesn't go with. */
export function notWith(combo: ComboLock, oracle: string): ComboCard[] {
  const works = worksIn(combo);
  return partnersIn(combo, oracle).filter((card) => !works(card.oracle_id, oracle));
}

export function worksWithText(combo: ComboLock, oracle: string): string {
  const partners = partnersIn(combo, oracle);
  const off = notWith(combo, oracle).length;
  if (partners.length === 1) return `${off ? "Not" : "Works"} with ${partners[0].name}`;
  return off ? `Works with ${partners.length - off} of ${partners.length}` : `Works with all ${partners.length}`;
}
