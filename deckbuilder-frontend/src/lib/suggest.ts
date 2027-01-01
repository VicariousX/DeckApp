import type { ComboCard, ComboKind, ComboLock } from "./combos";
import { allMechanics, firstName, onCatalogChanged, type MechanicDef } from "./mechanics/catalog";
import { mechanicLabel, type CommunityMark } from "./synergy/engine";
import { worksIn } from "./ways";

/**
 * Synergies guessed from card marks. A mark says a card causes a mechanic or benefits from it, so a
 * theme is the cards of one deck that cause something beside the ones that benefit from it. These are
 * only guesses: they never count as links until the person keeps one.
 */

export type DeckPiece = { card: ComboCard; cmc: number };

export type Suggestion = {
  /** The theme it came from. */
  id: string;
  /** Shaped like a link, so the web can draw it: what feeds it, then what gains from it. */
  combo: ComboLock;
  /** Why each card is in it, by oracle id. */
  why: Record<string, string>;
  /** New cards that didn't fit, because a side shows only so many. They come up once these are kept. */
  more: ComboCard[];
  /** The same with every card in it. */
  whole: ComboLock;
  /** The person's own link for this theme, which these cards would join. */
  into?: ComboLock;
};

export type Theme = {
  id: string;
  name: string;
  /** Marks that make a card gain from it. */
  gains: string[];
  /** Marks that make a card feed it. */
  feeds: string[];
  /** Gains from it by causing something: a sacrifice outlet wants tokens. */
  wants?: string[];
  /** Marks that only make a creature feed it: a Treasure that is sacrificed is no creature dying. */
  creatures?: string[];
  /** A card that does both stands with what feeds it: Teysa Karlov doubles death triggers, and has none herself. */
  feedsFirst?: boolean;
  /** Only cards of this type gain from it: nothing that sacrifices creatures helps an Aura into the graveyard. */
  only?: string;
  /** A card type that feeds it by being what it is. */
  type?: string;
  /** What the owner added to its feeds on the mark catalog page. */
  added?: { feeds: string[]; type?: string };
  /** Its mechanic was taken off the list. */
  retired?: boolean;
};

/** Suggestions the person has dealt with, and the cards that were in them then. */
export type Settled = Record<string, string[]>;

/** More than this on a side is hard to check at a glance. */
export const SIDE = 6;
/** At most this many cards with others they help both ways. */
const LOOPS = 3;
const PREFIX = "suggest:";
const MUTUAL = "loop-";

export const suggestionId = (theme: string) => PREFIX + theme;
/** Whether its cards help each other both ways, instead of one side helping the other. */
export const isMutual = (suggestion: Suggestion) => suggestion.id.startsWith(MUTUAL);
export const isSuggestion = (linkId: string) => linkId.startsWith(PREFIX);

/** These are all creatures. Treasure and the like stay out: most cards that want creatures have no use for them. */
const CREATURE_TOKENS = ["creature-tokens", "token-copy", "populate", "saprolings", "thopters", "servos", "fabricate", "afterlife", "myriad"];

/** Where the cause and the benefit go by different marks. */
const JOINED: Theme[] = [
  { id: "etb", name: "Creatures entering", gains: ["etb", "alliance"], feeds: ["etb", "blink", "flicker", "copy-creature", ...CREATURE_TOKENS] },
  { id: "death", name: "Creatures dying", gains: ["dies", "aristocrats", "morbid"], feeds: ["aristocrats", "dies", "exploit", "devour"], creatures: ["sacrifice"] },
  { id: "own-death", name: "Own death", gains: ["own-death"], feeds: ["own-death", "aristocrats", "exploit", "devour"], only: "Creature" },
  // Only cards that double triggers cause own-death and enters-ability.
  { id: "death-again", name: "Doubling death triggers", gains: ["dies", "aristocrats"], feeds: ["own-death"], feedsFirst: true },
  { id: "etb-again", name: "Doubling enters triggers", gains: ["etb", "alliance"], feeds: ["enters-ability"], feedsFirst: true },
  { id: "fodder", name: "Tokens to sacrifice", gains: ["sacrifice"], wants: ["aristocrats"], feeds: CREATURE_TOKENS },
  { id: "tokens", name: "Making tokens", gains: ["tokens"], feeds: [...CREATURE_TOKENS, "tokens", "artifact-tokens", "enchantment-tokens"] },
  { id: "go-wide", name: "Having many creatures", gains: ["go-wide", "creature-tokens"], feeds: CREATURE_TOKENS },
  { id: "plus1", name: "+1/+1 counters", gains: ["plus1", "modified", "any-counters"], feeds: ["plus1", "proliferate", "graft", "outlast", "bolster", "support", "adapt", "evolve", "mentor", "training"] },
  { id: "lifegain", name: "Gaining life", gains: ["lifegain", "lifelink-matter"], feeds: ["lifegain", "lifelink", "drain"] },
  { id: "graveyard", name: "Filling the graveyard", gains: ["gy-fill", "gy-recur", "gy-count", "threshold", "delirium", "descend", "undergrowth"], feeds: ["gy-fill", "surveil", "loot", "rummage", "dredge", "discard"] },
  { id: "discard", name: "Discarding", gains: ["discard", "discard-matters"], wants: ["madness"], feeds: ["discard", "loot", "rummage", "connive", "wheels", "cycling"] },
  { id: "draw", name: "Drawing cards", gains: ["draw"], feeds: ["draw", "loot", "wheels", "cantrip", "connive", "rummage"] },
  { id: "landfall", name: "Lands entering", gains: ["landfall"], feeds: ["landfall", "extra-lands", "fetch", "lander"] },
  { id: "lands-matter", name: "Lands you control", gains: ["lands-matter"], feeds: ["lands-matter", "landfall", "extra-lands", "lander"] },
  { id: "spells", name: "Casting instants and sorceries", gains: ["spellslinger", "magecraft", "noncreature-spell"], feeds: ["spellslinger", "copy-spell"], type: "Instant|Sorcery" },
  { id: "artifacts", name: "Artifacts", gains: ["artifacts-matter", "metalcraft"], feeds: ["artifacts-matter", "treasure", "clues", "food", "powerstone", "blood", "artifact-tokens"], type: "Artifact" },
  { id: "enchantments", name: "Enchantments", gains: ["enchantress", "constellation"], feeds: ["enchantress", "roles", "shrines", "enchantment-tokens"], type: "Enchantment" },
  { id: "gear", name: "Equipment", gains: ["equipment", "modified"], feeds: ["equipment"] },
  { id: "aura", name: "Auras", gains: ["aura", "modified"], feeds: ["aura", "roles"] },
  { id: "toughness", name: "Toughness and defenders", gains: ["toughness", "defender"], feeds: ["toughness", "defender", "walls"], type: "Wall" },
  { id: "connect", name: "Hitting players", gains: ["connect"], feeds: ["evasion", "extra-combat", "connect"] },
];

/** Named by what they are for, not by something a card can cause for another. */
const NOT_THEMES = new Set(["tribal", "lord", "changeling", "kindred", "colorless-creatures", "sea-creatures", "mounts", "nephilim", "outlaws", "planets", "command-zone", "partner", "creature-color", "color-spell", "modal", "hybrid", "same-name", "tap-untap"]);
const ODD: Record<string, string> = { elves: "Elf", wolves: "Wolf", werewolves: "Werewolf", dwarves: "Dwarf", allies: "Ally", mercenaries: "Mercenary", heroes: "Hero", phoenixes: "Phoenix", sphinxes: "Sphinx" };

/** Whether a mechanic's name is a theme's id, so a new one has to take another. */
export const isJoinedTheme = (id: string) => JOINED.some((theme) => theme.id === id);

const typesOf = (types: (string | undefined)[]) => [...new Set(types.flatMap((type) => type?.split("|") ?? []))].join("|") || undefined;

/** A theme with what the owner says also sets its mechanics off. */
function extended(theme: Theme, mechanics: (MechanicDef | undefined)[]): Theme {
  const feeds = [...new Set(mechanics.flatMap((mechanic) => mechanic?.fedBy ?? []))].filter((id) => !theme.feeds.includes(id));
  const type = typesOf(mechanics.map((mechanic) => mechanic?.cardType));
  if (!feeds.length && !type) return theme;
  return { ...theme, feeds: [...theme.feeds, ...feeds], type: typesOf([theme.type, type]), added: { feeds, type } };
}

const single = (mechanic: MechanicDef): Theme =>
  extended(
    {
      id: mechanic.id,
      name: mechanic.name,
      gains: [mechanic.id],
      feeds: [mechanic.id],
      type: mechanic.family === "tribes" && !mechanic.cardType ? ODD[mechanic.id] ?? (firstName(mechanic.id) ?? mechanic.name).replace(/s$/, "") : undefined,
      retired: mechanic.retired,
    },
    [mechanic]
  );

/** Every theme that can be suggested. Changed in place when the catalog changes. */
export const THEMES: Theme[] = [];
/** What a person can pick themselves: also the mechanics that are never suggested, or only as part of a wider theme. */
export const PICKABLE: Theme[] = [];

function build() {
  const every = allMechanics();
  const byId = new Map(every.map((mechanic) => [mechanic.id, mechanic]));
  const joined = new Set(JOINED.flatMap((theme) => theme.gains));
  const alone = every.filter((mechanic) => !mechanic.retired && !joined.has(mechanic.id) && (!NOT_THEMES.has(mechanic.id) || mechanic.fedBy?.length || mechanic.cardType));
  THEMES.splice(0, Infinity, ...JOINED.map((theme) => extended(theme, theme.gains.map((id) => byId.get(id)))), ...alone.map(single));
  const known = new Set(THEMES.map((theme) => theme.id));
  PICKABLE.splice(0, Infinity, ...THEMES, ...every.filter((mechanic) => !known.has(mechanic.id)).map(single));
}
build();
onCatalogChanged(build);

/** A card type as a pattern. It may have been typed by hand. */
export const typePattern = (type: string) => new RegExp(`\\b(${type.split("|").map((name) => name.replace(/[^\w\s'-]/g, "")).join("|")})\\b`);

export const idOf = (card: ComboCard) => card.oracle_id.toLowerCase();

/** The marks that can feed a theme, whatever card they are on. */
export const feedsOf = (theme: Theme) => [...theme.feeds, ...(theme.creatures ?? [])];
/** Whether a mark on this card feeds the theme. */
export const feedsBy = (theme: Theme, card: ComboCard, mark: string) =>
  theme.feeds.includes(mark) || (Boolean(theme.creatures?.includes(mark)) && /\bCreature\b/.test(card.type_line));

/** Reads a card's part in a theme from the marks: the mark it gains by, the one it feeds by, or its type. */
export function readMarks(marks: CommunityMark[]) {
  const causes = new Map<string, string[]>();
  const benefits = new Map<string, string[]>();
  for (const mark of marks) {
    const key = mark.key.toLowerCase();
    if (mark.relation !== "benefit") causes.set(key, [...(causes.get(key) ?? []), mark.mechanic]);
    if (mark.relation !== "cause") benefits.set(key, [...(benefits.get(key) ?? []), mark.mechanic]);
  }
  const read = (theme: Theme) => {
    const type = theme.type ? typePattern(theme.type) : null;
    const only = theme.only ? typePattern(theme.only) : null;
    return (card: ComboCard) => {
      const id = idOf(card);
      return {
        gain: (!only || only.test(card.type_line) ? benefits.get(id)?.find((mark) => theme.gains.includes(mark)) : undefined) ?? causes.get(id)?.find((mark) => theme.wants?.includes(mark)),
        feed: causes.get(id)?.find((mark) => feedsBy(theme, card, mark)),
        typed: Boolean(type?.test(card.type_line)),
      };
    };
  };
  return { causes, benefits, read };
}

/**
 * The themes found in a deck, strongest first. Pairs that are already in the person's own links are
 * left out, and a theme they dealt with only comes back for cards that are new in it.
 */
export function suggestFor(pieces: DeckPiece[], marks: CommunityMark[], mine: ComboLock[] = [], settled: Settled = {}, wide: Record<string, number> = {}): Suggestion[] {
  const cards = [...new Map(pieces.filter((piece) => !/\bBasic\b/.test(piece.card.type_line)).map((piece) => [idOf(piece.card), piece])).values()];
  const { causes, read } = readMarks(marks);
  const known = knownPairs(mine);
  const found: (Suggestion & { weight: number })[] = [];
  /** Which themes one card feeds another in, for the marked ones. */
  const helps = new Map<string, Set<string>>();

  for (const theme of THEMES) {
    const part = read(theme);
    const gains: { piece: DeckPiece; why: string }[] = [];
    const feeds: { piece: DeckPiece; why: string; marked: boolean }[] = [];
    for (const piece of cards) {
      const { gain, feed, typed } = part(piece.card);
      // A card that does both stands with the ones that gain, where there are fewer of them.
      if (gain && !(theme.feedsFirst && feed)) gains.push({ piece, why: mechanicLabel(gain) });
      else if (feed) feeds.push({ piece, why: mechanicLabel(feed), marked: true });
      else if (typed) feeds.push({ piece, why: theme.type!.replaceAll("|", " or "), marked: false });
    }
    // Every card in it does both, such as Slivers: one of them is enough for the other side.
    if (!feeds.length && gains.length > 1) {
      const both = gains.findIndex(({ piece }) => part(piece.card).feed || part(piece.card).typed);
      if (both >= 0) feeds.push({ ...gains.splice(both, 1)[0], marked: true });
    }
    if (isJoinedTheme(theme.id)) {
      const givers = cards.filter(({ card }) => causes.get(idOf(card))?.some((mark) => feedsBy(theme, card, mark))).map(({ card }) => idOf(card));
      for (const { piece } of gains) {
        for (const giver of givers) {
          const key = `${giver}>${idOf(piece.card)}`;
          helps.set(key, (helps.get(key) ?? new Set()).add(theme.id));
        }
      }
    }
    const done = new Set(settled[theme.id]);
    const open = (a: DeckPiece, b: DeckPiece) => {
      const [x, y] = [idOf(a.card), idOf(b.card)];
      return !known.has(pair(x, y)) && !(done.has(x) && done.has(y));
    };
    const into = mine.find((link) => isThemeLink(link, theme.name));
    const has = new Set(into?.columns.flatMap((column) => column.cards.map(idOf)));
    const fresh = ({ piece }: { piece: DeckPiece }) => !has.has(idOf(piece.card));
    const cheap = (a: { piece: DeckPiece }, b: { piece: DeckPiece }) => a.piece.cmc - b.piece.cmc || a.piece.card.name.localeCompare(b.piece.card.name);
    const left = feeds.filter((feed) => gains.some((gain) => open(feed.piece, gain.piece))).sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || Number(b.marked) - Number(a.marked) || cheap(a, b));
    const right = gains.filter((gain) => feeds.some((feed) => open(feed.piece, gain.piece))).sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || cheap(a, b));
    if (!left.length || !right.length) continue;
    const side = wide[theme.id] ?? SIDE;
    const shown = { left: left.slice(0, side), right: right.slice(0, side) };
    found.push({
      id: theme.id,
      combo: asLink(theme, shown.left, shown.right),
      whole: asLink(theme, left, right),
      into,
      why: Object.fromEntries([...shown.left, ...shown.right].map(({ piece, why }) => [idOf(piece.card), why])),
      more: [...left.slice(side), ...right.slice(side)].filter(fresh).map(({ piece }) => piece.card),
      weight: Math.min(left.filter((feed) => feed.marked).length, SIDE) + Math.min(right.length, SIDE),
    });
  }
  found.sort((a, b) => b.weight - a.weight || a.combo.name.localeCompare(b.combo.name));
  return [...loopsIn(cards, helps, known, settled, wide), ...found];
}

/**
 * Cards that feed each other in different ways. That is a synergy both ways and no more: marks don't
 * say what a turn round costs, so they can't tell whether it goes on for as long as you want.
 */
function loopsIn(cards: DeckPiece[], helps: Map<string, Set<string>>, known: Set<string>, settled: Settled, wide: Record<string, number>): Suggestion[] {
  const names = new Map(JOINED.map((theme) => [theme.id, theme.name]));
  const ways = (a: string, b: string) => [...(helps.get(`${a}>${b}`) ?? [])];
  const used = new Set<string>();
  const loops = cards
    .map(({ card }) => {
      const id = idOf(card);
      const done = new Set(settled[`${MUTUAL}${id}`]);
      const others = cards.filter((other) => {
        const there = idOf(other.card);
        if (there === id || done.has(there) || known.has(pair(id, there))) return false;
        const back = ways(there, id);
        return ways(id, there).some((way) => back.some((other) => other !== way));
      });
      return { card, id, others: others.map((other) => other.card) };
    })
    .filter((loop) => loop.others.length > 0)
    .sort((a, b) => b.others.length - a.others.length || a.card.name.localeCompare(b.card.name));
  const found: Suggestion[] = [];
  for (const { card, id, others } of loops) {
    const left = others.filter((other) => !used.has(pair(id, idOf(other))));
    if (!left.length || found.length === LOOPS) continue;
    for (const other of left) used.add(pair(id, idOf(other)));
    const side = wide[`${MUTUAL}${id}`] ?? SIDE;
    const shown = left.slice(0, side);
    const say = (list: string[]) => [...new Set(list)].map((way) => names.get(way)).join(", ");
    const loop = (cards: ComboCard[]) => guess(`${MUTUAL}${id}`, "Help each other", "synergy", [["", [card]], ["", cards]]);
    found.push({
      id: `${MUTUAL}${id}`,
      combo: loop(shown),
      whole: loop(left),
      why: {
        [id]: say(shown.flatMap((other) => ways(id, idOf(other)))),
        ...Object.fromEntries(shown.map((other) => [idOf(other), say(ways(idOf(other), id))])),
      },
      more: left.slice(side),
    });
  }
  return found;
}

const FEEDS = "Cause";
const GAINS = "Benefit";
/** What the two sides were called at first, on links kept then. */
const EARLIER = ["Feeds it", "Gains from it"];

const asLink = (theme: Theme, feeds: { piece: DeckPiece }[], gains: { piece: DeckPiece }[]) =>
  guess(theme.id, theme.name, "synergy", [[FEEDS, feeds.map(({ piece }) => piece.card)], [GAINS, gains.map(({ piece }) => piece.card)]]);

/** A link kept from this theme before, unless its pairs were picked by hand since. */
const isThemeLink = (link: ComboLock, name: string) =>
  link.kind === "synergy" && !link.links && link.name === name && link.columns.length === 2 && [[FEEDS, GAINS], EARLIER].some((names) => link.columns.every((part, i) => part.label === names[i]));

/** The person's own link with a suggestion's cards in it as well. */
export function joinTheme(link: ComboLock, suggested: ComboLock): ComboLock {
  const has = new Set(link.columns.flatMap((column) => column.cards.map(idOf)));
  return {
    ...link,
    columns: link.columns.map((column, i) => ({ ...column, cards: [...column.cards, ...(suggested.columns[i]?.cards ?? []).filter((card) => !has.has(idOf(card)))] })),
    updated_at: new Date().toISOString(),
  };
}

const guess = (id: string, name: string, kind: ComboKind, parts: [string, ComboCard[]][]): ComboLock => ({
  id: suggestionId(id),
  name,
  kind,
  columns: parts.map(([label, cards], i) => ({ id: `${suggestionId(id)}:${i}`, label, face: 0, cards })),
  updated_at: "",
});

export const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Pairs of cards that already work together in a link of the person's own. */
export function knownPairs(mine: ComboLock[]): Set<string> {
  const known = new Set<string>();
  for (const combo of mine) {
    const works = worksIn(combo);
    for (const ids of combo.columns.flatMap((part) => part.together ?? [])) ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => known.add(pair(a.toLowerCase(), b.toLowerCase()))));
    combo.columns.forEach((part, i) =>
      combo.columns.slice(i + 1).forEach((other) =>
        part.cards.forEach((a) => other.cards.forEach((b) => works(a.oracle_id, b.oracle_id) && known.add(pair(idOf(a), idOf(b)))))
      )
    );
  }
  return known;
}

/** What a deck page knows about them. */
export type DeckSuggestions = {
  on: boolean;
  list: Suggestion[];
  total: number;
  loading: boolean;
  toggle: () => void;
};
