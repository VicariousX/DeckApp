import { marksOn, partIn } from "./comboPlan";
import type { ComboCard, ComboLock } from "./combos";
import { linkInDeck } from "./links";
import { THEMES, idOf, knownPairs, pair, readMarks, type Theme } from "./suggest";
import type { CommunityMark } from "./synergy/engine";

/**
 * How much a deck works together: the average, over its nonland cards, of how close each one comes to
 * having three partners. Any pile of good cards shares some themes, so partners only count in themes
 * the deck has more of than cards in general do. Counting every shared theme was tried on 39 real
 * decks and scored random piles above them; against chance, the decks come out ahead.
 */

/** Of 1,000 nonland cards, how many feed each theme and how many gain from it. The rest are rarer. */
const USUAL = Object.fromEntries(
  `
  etb:156,37 death:62,34 own-death:35,17 death-again:1,33 etb-again:1,37 fodder:143,39 tokens:184,10 go-wide:139,11 plus1:103,22 lifegain:82,19 graveyard:61,12 discard:44,5 draw:245,33 landfall:40,16 lands-matter:42,20 spells:134,24
  artifacts:255,44 artifact-tokens:61,4 artifact-etb:0,8 attackers:0,14 opponent-draws:0,6 extra-combat:6,0 enchantments:187,23 gear:35,11 aura:26,10 connect:22,46 toughness:15,9 stax:18,0 rocks:40,1 dorks:48,3 cost-reduce:44,1 combat-trigger:71,0
  evasion:16,0 goad:7,0 ping:6,0 lifeloss:19,4 historic:0,5 vehicles:7,4 pw:15,13 sagas:19,3 counterspell:16,1 removal:103,0 wipe:25,0 theft:20,0 hate:8,0
  morph:7,2 bounce:24,0 exile:10,2 reanimate:21,0 flashback:9,1 impulse:28,1 tutor:44,0 ramp:110,0 conditional-ramp:57,0 mana-fixing:79,0 ritual:19,0 rogues:13,2 shamans:12,1 druids:37,1 allies:7,3
  transform:15,0 adventure:5,1 humans:177,3 elves:43,12 goblins:13,4 zombies:17,4 vampires:6,2 soldiers:19,2 wizards:63,9 dragons:16,4 angels:9,1 spirits:19,4
  merfolk:10,2 dinosaurs:8,2 cats:15,1 warriors:45,3 clerics:12,2 eldrazi:9,1 phyrexian:28,1 robots:7,0 politics:7,0 treasure:27,5 clues:6,2 food:16,12
  minus1:6,1 group-hug:16,0 token-copy:27,0 mill:25,1 blink:13,0 loot:11,0 rummage:5,0 surveil:8,1 connive:13,2 scry:14,1 topdeck:31,1 bottom-library:12,0
  hand-size:9,5 land-destruction:10,0 extra-lands:24,0 first-strike:15,0 double-strike:8,0 trample:60,0 menace:15,0 deathtouch:16,1 vigilance:44,0 haste:39,2
  fight:6,0 burn:56,4 drain:13,0 pay-life:13,0 lifelink:26,0 classes:5,0 shrines:12,12 cantrip:10,0 x-spell:22,1 copy-spell:9,0 copy-creature:5,0 tax:8,0
  protection:8,0 hexproof:13,0 ward:14,0 gy-hate:14,0 flash:19,0 flying:92,2 indestructible:33,0 cycling:13,2 kicker:8,0 living-weapon:6,0 beasts:10,1
  elementals:21,2 faeries:7,1 hydras:7,0 horrors:13,1 illusions:7,1 insects:5,0 snakes:6,0 wolves:10,6 birds:18,4 constructs:10,0 advisors:10,0
  artificers:14,0 gods:7,0 walls:7,1 alt-win:8,0 planechase:8,0 firebending:7,0 heal:9,0 regenerate:8,0 earthbend:6,0 ferocious:0,9 legacy:0,12 seek-out:0,10
  dice:5,2 devotion:0,6 additional-trigger:12,0 spiders:8,3 bears:6,0 dogs:14,2 plants:8,1 monks:7,0 uncounterable:16,0 phyrexian-mana:7,0 named-counters:14,0
  villains:22,5 citizens:9,0 heroes:46,10 enters-ability:0,89 put-into-play:12,0 pump:8,0 team-pump:7,0 keyword-counters:5,1 reach:19,0 free-spell:16,0
  heroic:0,1 paradox:0,9 creature-spell:0,9 flurry:0,6 cast-spell:0,8
`.trim().split(/\s+/).map((entry) => {
    const [id, rates] = entry.split(":");
    return [id, rates.split(",").map((rate) => Number(rate) / 1000)];
  })
);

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
export const TYPICAL = { low: 33, high: 61 };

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

export function deckSynergy(cards: ComboCard[], marks: CommunityMark[], mine: ComboLock[] = []): DeckSynergy {
  const list = [...new Map(cards.filter((card) => !/\bLand\b/.test(card.type_line)).map((card) => [idOf(card), card])).values()];
  const n = list.length;
  const { read } = readMarks(marks);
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
