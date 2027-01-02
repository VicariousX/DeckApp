import { marksOn, partIn } from "./comboPlan";
import type { ComboCard, ComboLock } from "./combos";
import { linkInDeck } from "./links";
import { THEMES, idOf, knownPairs, pair, readMarks, type Theme } from "./suggest";
import type { TakenOut } from "./takenOut";
import { USUAL } from "./mechanics/usual";
import type { CommunityMark } from "./synergy/engine";

/**
 * How much a deck works together: the average, over its nonland cards, of how close each one comes to
 * having three partners. Any pile of good cards shares some themes, so partners only count in themes
 * the deck has more of than cards in general do. Counting every shared theme was tried on 39 real
 * decks and scored random piles above them; against chance, the decks come out ahead.
 */

/** About how many of 1,000 nonland cards have each type, for the themes that got one on the mark catalog page. */
const TYPES: Record<string, number> = { Creature: 580, Artifact: 200, Enchantment: 150, Instant: 110, Sorcery: 110, Planeswalker: 13, Legendary: 150 };
/** The same for a mark or a type nobody counted. */
const RARE = 0.01;

/** How often cards in general feed a theme and gain from it. What the owner added to it makes feeding it commoner. */
function usual(theme: Theme): [number, number] {
  const [feeds, gains] = USUAL[theme.id] ?? [0, 0];
  const added = [
    ...(theme.added?.feeds ?? []).map((id) => USUAL[id]?.[0] ?? RARE),
    ...(theme.added?.type?.split("|") ?? []).map((type) => (TYPES[type] ? TYPES[type] / 1000 : RARE)),
  ];
  return [1 - added.reduce((none, rate) => none * (1 - rate), 1 - feeds), gains];
}

/** Partners a card needs to count in full. */
const PARTNERS = 3;
/** A theme weaker than this is more likely chance than a plan. */
export const CLEAR = 0.3;
/** Fewer cards than this are not a theme. */
const MINOR = 4;
const MINOR_KEPT = 3;
/** Fewer nonland cards than this say little. */
export const ENOUGH = 20;
/** The middle half of the Commander decks it was tried on. */
export const TYPICAL = { low: 51, high: 78 };

export type DeckTheme = { id: string; name: string; strength: number; feeds: ComboCard[]; gains: ComboCard[]; count: number };

export type DeckSynergy = {
  /** 0 to 100. */
  score: number;
  cards: number;
  /** Cards with something to work with, and how many of those are in a pair the person vouched for. */
  connected: number;
  verified: number;
  /** What the deck leans on, the most common first. */
  themes: DeckTheme[];
  /** Themes it has some of, but too little to tell from chance. The three furthest above it, the most common first. */
  minor: DeckTheme[];
  /** Cards with the most partners. */
  core: ComboCard[];
  /** Cards with nothing, or next to nothing, to work with here. */
  alone: ComboCard[];
};

const ramp = (value: number) => Math.min(1, Math.max(0, value));
/** How far a count is above what chance gives, in standard deviations. */
const above = (count: number, n: number, rate: number) => (count - n * rate) / Math.sqrt(n * rate * (1 - rate) + 0.5);

export function deckSynergy(cards: ComboCard[], marks: CommunityMark[], mine: ComboLock[] = [], out: TakenOut[] = []): DeckSynergy {
  const list = [...new Map(cards.filter((card) => !/\bLand\b/.test(card.type_line)).map((card) => [idOf(card), card])).values()];
  const n = list.length;
  const { read } = readMarks(marks, out);
  const works = list.map(() => new Float64Array(n));
  const found: (DeckTheme & { lift: number })[] = [];

  for (const theme of THEMES) {
    const part = read(theme);
    const parts = list.map((card) => {
      const { gain, feed, typed } = part(card);
      return { gain: Boolean(gain), feed: Boolean(feed) || typed };
    });
    const gains = parts.filter((item) => item.gain).length;
    if (!gains || !parts.some((item) => item.feed)) continue;
    const paired = (i: number, j: number) => i !== j && ((parts[i].feed && parts[j].gain) || (parts[j].feed && parts[i].gain));
    const inIt = list.map((_, i) => list.some((_, j) => paired(i, j)));
    const count = inIt.filter(Boolean).length;
    const [feedRate, gainRate] = usual(theme);
    const either = Math.max(0.004, feedRate + gainRate - feedRate * gainRate);
    // Each ramp keeps one card more or less from tipping a whole theme in or out.
    const strength = ramp((above(count, n, either) - 1.5) / 2.5) * ramp((count - 3) / 3) * ramp(above(gains, n, gainRate) / 0.75);
    if (count < MINOR) continue;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (strength && paired(i, j)) works[i][j] = Math.max(works[i][j], strength);
    const members = list.filter((_, i) => inIt[i]);
    const gaining = new Set(list.filter((_, i) => parts[i].gain));
    found.push({
      lift: above(count, n, either),
      id: theme.id, name: theme.name, strength, count,
      feeds: members.filter((card) => !gaining.has(card)),
      gains: members.filter((card) => gaining.has(card)),
    });
  }

  // What the person marked on a combo ties its pieces to the cards that feed it or gain from it.
  const { helps, rewards } = partIn(marks);
  const inDeck = new Set(cards.map(idOf));
  for (const combo of mine) {
    if (!combo.feeds?.length && !combo.gains?.length) continue;
    if (!linkInDeck(combo, inDeck).ready) continue;
    const own = new Set(combo.columns.flatMap((column) => column.cards.map(idOf)));
    const feeds = helps(marksOn(combo).gains ?? []);
    const gains = rewards(marksOn(combo).feeds ?? []);
    list.forEach((card, i) => {
      if (own.has(idOf(card)) || !(feeds(card) || gains(card))) return;
      list.forEach((piece, j) => {
        if (own.has(idOf(piece))) works[i][j] = works[j][i] = 1;
      });
    });
  }

  // Someone vouched for these, so two of them are enough.
  const known = knownPairs(mine);
  const vouched = new Set<number>();
  if (known.size) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j || !known.has(pair(idOf(list[i]), idOf(list[j])))) continue;
        works[i][j] = PARTNERS / 2;
        vouched.add(i);
      }
    }
  }

  const partners = list.map((card, i) => ({ card, sum: works[i].reduce((sum, value) => sum + value, 0) }));
  return {
    score: n ? Math.round((partners.reduce((sum, item) => sum + Math.min(item.sum / PARTNERS, 1), 0) / n) * 100) : 0,
    cards: n,
    connected: partners.filter((item) => item.sum >= 1).length,
    verified: vouched.size,
    themes: found.filter((theme) => theme.strength >= CLEAR).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    minor: found.filter((theme) => theme.strength < CLEAR && theme.lift > 0).sort((a, b) => b.lift - a.lift || a.name.localeCompare(b.name)).slice(0, MINOR_KEPT).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    core: partners.filter((item) => item.sum >= PARTNERS).sort((a, b) => b.sum - a.sum || a.card.name.localeCompare(b.card.name)).slice(0, 4).map((item) => item.card),
    alone: partners.filter((item) => item.sum < 1).map((item) => item.card).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
