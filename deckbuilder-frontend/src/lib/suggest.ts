import type { ComboCard, ComboKind, ComboLock } from "./combos";
import { allMechanics, bundled, firstName, onCatalogChanged, type MechanicDef } from "./mechanics/catalog";
import { EVENTS, HANDED, PARTS } from "./mechanics/mesh";
import { rarityOf } from "./mechanics/usual";
import { mechanicLabel, type CommunityMark } from "./synergy/engine";
import { LOOP, apartIn, apartTheme, takenFrom, type TakenOut } from "./takenOut";
import { NO_TASTE, doubtedMarks, liking, type Taste } from "./taste";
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
  /** The mark each card is in it for, by oracle id. One without is there for its card type, or because the cards help each other. */
  marks: Record<string, string>;
  /** In how many decks this theme was hidden, where that put it last. */
  hiddenIn?: number;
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
  /** Only helps when it is given to another card. */
  handed?: boolean;
  /** Cards of this type don't want it, whatever they cause. */
  spares?: string;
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

/** Themes that need more than the mesh says. */
const MORE: Record<string, Partial<Theme>> = {
  // A fetch land asks for 1 life. That is a cost, and no reason to gain some.
  lifegain: { spares: "Land" },
  death: { creatures: ["sacrifice"] },
  "own-death": { only: "Creature" },
  "death-again": { feedsFirst: true },
  "etb-again": { feedsFirst: true },
  "attack-again": { feedsFirst: true },
};

/** True of nearly every deck, so it says nothing about one. */
const EVERYWHERE = new Set(["mana", "colors", "commander"]);

const makers = (event: string) => [...PARTS].filter(([, part]) => part.makes.includes(event)).map(([id]) => id);

/** One theme for each thing that can happen: what makes it happen beside what it helps. */
const JOINED: Theme[] = EVENTS.map(([id, name, type]) => ({
  id, name, type,
  gains: [...PARTS].filter(([, part]) => part.benefits.includes(id)).map(([mechanic]) => mechanic),
  wants: [...PARTS].filter(([, part]) => part.wants.includes(id)).map(([mechanic]) => mechanic),
  feeds: makers(id),
  handed: HANDED.has(id),
  ...MORE[id],
}));
const EVENT = new Map(JOINED.map((theme) => [theme.id, theme]));

/** Named by what they are for, not by something a card can cause for another. */
const NOT_THEMES = new Set(["tribal", "lord", "changeling", "kindred", "any-type", "colorless-creatures", "sea-creatures", "mounts", "nephilim", "outlaws", "planets", "command-zone", "partner", "creature-color", "color-spell", "modal", "hybrid", "same-name", "tap-untap"]);
const ODD: Record<string, string> = { elves: "Elf", wolves: "Wolf", werewolves: "Werewolf", dwarves: "Dwarf", allies: "Ally", mercenaries: "Mercenary", heroes: "Hero", phoenixes: "Phoenix", sphinxes: "Sphinx" };

/** Whether a mechanic's name is a theme's id, so a new one has to take another. */
export const isJoinedTheme = (id: string) => JOINED.some((theme) => theme.id === id);

const typesOf = (types: (string | undefined)[]) => [...new Set(types.flatMap((type) => type?.split("|") ?? []))].join("|") || undefined;

/** What the owner says also sets a mechanic off, past what the mesh has from the start. */
const addedTo = (mechanic: MechanicDef) => {
  const first = bundled(mechanic.id);
  return { feeds: (mechanic.fedBy ?? []).filter((id) => !first?.fedBy?.includes(id)), type: mechanic.cardType === first?.cardType ? undefined : mechanic.cardType };
};

/** A theme with that in it. */
function extended(theme: Theme, mechanics: MechanicDef[]): Theme {
  const more = mechanics.map(addedTo);
  const feeds = [...new Set(more.flatMap((item) => item.feeds))].filter((id) => !theme.feeds.includes(id));
  const type = typesOf(more.map((item) => item.type));
  if (!feeds.length && !type) return theme;
  return { ...theme, feeds: [...theme.feeds, ...feeds], type: typesOf([theme.type, type]), added: { feeds, type } };
}

/** The event a mechanic's own additions go to. */
const homeOf = (id: string) => (EVENT.has(id) ? id : PARTS.get(id)?.benefits.find((event) => EVENT.has(event)));

/** A theme for one mechanic, with everything that helps it. */
function single(mechanic: MechanicDef): Theme {
  const events = (PARTS.get(mechanic.id)?.benefits ?? []).map((id) => EVENT.get(id)).filter((theme): theme is Theme => Boolean(theme));
  const tribe = mechanic.family === "tribes" && !mechanic.cardType ? ODD[mechanic.id] ?? (firstName(mechanic.id) ?? mechanic.name).replace(/s$/, "") : undefined;
  const wants = [...PARTS].filter(([, part]) => part.wants.includes(mechanic.id) || part.benefits.includes(mechanic.id));
  return extended(
    {
      id: mechanic.id,
      name: mechanic.name,
      gains: [...new Set([mechanic.id, ...wants.filter(([, part]) => part.benefits.includes(mechanic.id)).map(([id]) => id)])],
      wants: wants.filter(([, part]) => part.wants.includes(mechanic.id)).map(([id]) => id),
      feeds: [...new Set([mechanic.id, ...(tribe ? ["any-type"] : []), ...events.flatMap((theme) => theme.feeds)])],
      type: typesOf([tribe, ...events.map((theme) => theme.type)]),
      retired: mechanic.retired,
    },
    [mechanic]
  );
}

/** Every theme that can be suggested. Changed in place when the catalog changes. */
export const THEMES: Theme[] = [];
/** What a person can pick themselves: also the mechanics that are never suggested, or only as part of a wider theme. */
export const PICKABLE: Theme[] = [];

function build() {
  const every = allMechanics();
  const events = JOINED.map((theme) => extended(theme, every.filter((mechanic) => homeOf(mechanic.id) === theme.id)));
  // In the mesh by what it waits for, unless only cards with the same mark help it.
  const inMesh = (id: string) => EVENT.has(id) || PARTS.get(id)?.benefits.some((event) => EVENT.has(event)) && !PARTS.get(id)!.benefits.includes(id);
  const alone = every.filter((mechanic) => !mechanic.retired && !inMesh(mechanic.id) && (!NOT_THEMES.has(mechanic.id) || mechanic.fedBy?.length || mechanic.cardType));
  THEMES.splice(0, Infinity, ...events.filter((theme) => !EVERYWHERE.has(theme.id)), ...alone.map(single));
  const known = new Set(THEMES.map((theme) => theme.id));
  PICKABLE.splice(0, Infinity, ...THEMES, ...events.filter((theme) => EVERYWHERE.has(theme.id)), ...every.filter((mechanic) => !known.has(mechanic.id)).map(single));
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

/** Reads a card's part in a theme from the marks: the mark it gains by, the one it feeds by, or its type. None where the person took it out. */
export function readMarks(marks: CommunityMark[], out: TakenOut[] = []) {
  const taken = takenFrom(out);
  const causes = new Map<string, string[]>();
  const benefits = new Map<string, string[]>();
  /** Marks for what a card does only to itself, and for what it only waits for from one type or from opponents. */
  const own = new Set<string>();
  const narrow = new Set<string>();
  for (const mark of marks) {
    const key = mark.key.toLowerCase();
    if (mark.gives === "itself") own.add(`${key} ${mark.mechanic}`);
    if (mark.watches) narrow.add(`${key} ${mark.mechanic}`);
    if (mark.relation !== "benefit") causes.set(key, [...(causes.get(key) ?? []), mark.mechanic]);
    if (mark.relation !== "cause") benefits.set(key, [...(benefits.get(key) ?? []), mark.mechanic]);
  }
  const read = (theme: Theme) => {
    const type = theme.type ? typePattern(theme.type) : null;
    const only = theme.only ? typePattern(theme.only) : null;
    const spares = theme.spares ? typePattern(theme.spares) : null;
    return (card: ComboCard) => {
      const id = idOf(card);
      if (taken.theme(theme.id, id)) return { gain: undefined, feed: undefined, typed: false };
      return {
        gain: (!only || only.test(card.type_line) ? benefits.get(id)?.find((mark) => theme.gains.includes(mark) && !(isJoinedTheme(theme.id) && narrow.has(`${id} ${mark}`))) : undefined) ?? (spares?.test(card.type_line) ? undefined : causes.get(id)?.find((mark) => theme.wants?.includes(mark))),
        feed: causes.get(id)?.find((mark) => feedsBy(theme, card, mark) && !(theme.handed && own.has(`${id} ${mark}`))),
        typed: Boolean(type?.test(card.type_line)),
      };
    };
  };
  return { causes, benefits, read };
}

/** Whether the first card helps the second by what their text says. Ids are in small letters. */
export type Agrees = (from: string, to: string) => boolean;
export type ByText = {
  agrees: Agrees;
  /** Whether their text says that in this theme the first does not help the second. */
  denies?: (from: string, to: string, theme: string) => boolean;
};
const NO_TEXT: ByText = { agrees: () => false };
/** What a card counts for when only its marks say it works here. Links its text bears out are right more often. */
const MARKS_ONLY = 0.5;

/**
 * The themes found in a deck: first the ones the cards' text bears out, each time strongest first.
 * The text misses much, so what it doesn't bear out is still shown, and only what it contradicts is
 * left out: tokens don't help a card that waits for Equipment. Pairs that are
 * already in the person's own links are left out, and a theme they dealt with only comes back for
 * cards that are new in it. What they kept, hid and took out before moves things up or down.
 */
export function suggestFor(pieces: DeckPiece[], marks: CommunityMark[], mine: ComboLock[] = [], settled: Settled = {}, wide: Record<string, number> = {}, { agrees, denies }: ByText = NO_TEXT, out: TakenOut[] = [], taste: Taste = NO_TASTE): Suggestion[] {
  const cards = [...new Map(pieces.filter((piece) => !/\bBasic\b/.test(piece.card.type_line)).map((piece) => [idOf(piece.card), piece])).values()];
  const { read, causes, benefits } = readMarks(marks, out);
  const taken = takenFrom(out);
  const known = knownPairs(mine);
  const found: (Suggestion & { weight: number; agreed: boolean; last: boolean })[] = [];
  /** Which themes one card feeds another in, for the marked ones. */
  const helps = new Map<string, Set<string>>();

  for (const theme of THEMES) {
    const part = read(theme);
    const into = mine.find((link) => isThemeLink(link, theme.name));
    const has = new Set(into?.columns.flatMap((column) => column.cards.map(idOf)));
    const doubted = doubtedMarks(theme, out, { causes, benefits }, into);
    const dropped = new Set(taste.dropped[theme.id]);
    /** Two cards that don't go together here: the person said so, or their text does. */
    const parted = (from: string, to: string) => taken.pair(theme.id, from, to) || Boolean(denies?.(from, to, theme.id));
    const gains: { piece: DeckPiece; why: string; mark?: string }[] = [];
    const feeds: { piece: DeckPiece; why: string; mark?: string; marked: boolean }[] = [];
    /** In it for the same reason as cards the person took out, or left out themselves before. */
    const doubtful = new Set<DeckPiece>();
    for (const piece of cards) {
      const { gain, feed, typed } = part(piece.card);
      // A card that does both stands with the ones that gain, where there are fewer of them.
      const gaining = gain && !(theme.feedsFirst && feed);
      if (dropped.has(idOf(piece.card)) || (gaining ? doubted.benefit.has(gain) : feed && doubted.cause.has(feed))) doubtful.add(piece);
      if (gaining) gains.push({ piece, why: mechanicLabel(gain), mark: gain });
      else if (feed) feeds.push({ piece, why: mechanicLabel(feed), mark: feed, marked: true });
      else if (typed) feeds.push({ piece, why: theme.type!.replaceAll("|", " or "), marked: false });
    }
    // Every card in it does both, such as Slivers: one of them is enough for the other side.
    if (!feeds.length && gains.length > 1) {
      const both = gains.findIndex(({ piece }) => part(piece.card).feed || part(piece.card).typed);
      if (both >= 0) feeds.push({ ...gains.splice(both, 1)[0], marked: true });
    }
    if (isJoinedTheme(theme.id)) {
      const givers = cards.filter(({ card }) => part(card).feed).map(({ card }) => idOf(card));
      for (const { piece } of gains) {
        for (const giver of givers) {
          if (parted(giver, idOf(piece.card))) continue;
          const key = `${giver}>${idOf(piece.card)}`;
          helps.set(key, (helps.get(key) ?? new Set()).add(theme.id));
        }
      }
    }
    const done = new Set(settled[theme.id]);
    const open = (a: DeckPiece, b: DeckPiece) => {
      const [x, y] = [idOf(a.card), idOf(b.card)];
      return !parted(x, y) && !known.has(pair(x, y)) && !(done.has(x) && done.has(y));
    };
    const fresh = ({ piece }: { piece: DeckPiece }) => !has.has(idOf(piece.card));
    const cheap = (a: { piece: DeckPiece }, b: { piece: DeckPiece }) => a.piece.cmc - b.piece.cmc || a.piece.card.name.localeCompare(b.piece.card.name);
    const agreed = new Set<DeckPiece>();
    for (const feed of feeds) {
      for (const gain of gains) {
        if (open(feed.piece, gain.piece) && agrees(idOf(feed.piece.card), idOf(gain.piece.card))) agreed.add(feed.piece).add(gain.piece);
      }
    }
    const first = (a: { piece: DeckPiece }, b: { piece: DeckPiece }) => Number(fresh(b)) - Number(fresh(a)) || Number(doubtful.has(a.piece)) - Number(doubtful.has(b.piece)) || Number(agreed.has(b.piece)) - Number(agreed.has(a.piece));
    const count = (side: { piece: DeckPiece }[]) => Math.min(side.reduce((sum, { piece }) => sum + (agreed.has(piece) ? 1 : MARKS_ONLY) * (doubtful.has(piece) ? MARKS_ONLY : 1), 0), SIDE);
    const left = feeds.filter((feed) => gains.some((gain) => open(feed.piece, gain.piece))).sort((a, b) => first(a, b) || Number(b.marked) - Number(a.marked) || cheap(a, b));
    const right = gains.filter((gain) => feeds.some((feed) => open(feed.piece, gain.piece))).sort((a, b) => first(a, b) || cheap(a, b));
    if (!left.length || !right.length) continue;
    const side = wide[theme.id] ?? SIDE;
    const goes = (feed: { piece: DeckPiece }, gain: { piece: DeckPiece }) => !parted(idOf(feed.piece.card), idOf(gain.piece.card));
    const shown = { left: left.slice(0, side), right: right.slice(0, side) };
    // One that goes with none of the cards that fit beside it would stand there alone.
    shown.right = shown.right.filter((gain) => shown.left.some((feed) => goes(feed, gain)));
    shown.left = shown.left.filter((feed) => shown.right.some((gain) => goes(feed, gain)));
    if (!shown.left.length) continue;
    const link = (left: typeof feeds, right: typeof gains) => withoutPairs(asLink(theme, left, right), parted);
    const { factor, last, hiddenIn } = liking(taste, theme.id, Boolean(into));
    found.push({
      id: theme.id,
      combo: link(shown.left, shown.right),
      whole: link(left, right),
      into,
      why: Object.fromEntries([...shown.left, ...shown.right].map(({ piece, why }) => [idOf(piece.card), why])),
      marks: Object.fromEntries([...shown.left, ...shown.right].flatMap(({ piece, mark }) => (mark ? [[idOf(piece.card), mark]] : []))),
      hiddenIn: last ? hiddenIn : undefined,
      more: [...left, ...right].filter((item) => fresh(item) && ![...shown.left, ...shown.right].some(({ piece }) => piece === item.piece)).map(({ piece }) => piece.card),
      weight: (count(left.filter((feed) => feed.marked)) + count(right)) * rarityOf(theme.id) * factor,
      agreed: agreed.size > 0,
      last,
    });
  }
  found.sort((a, b) => Number(a.last) - Number(b.last) || Number(b.agreed) - Number(a.agreed) || b.weight - a.weight || a.combo.name.localeCompare(b.combo.name));
  const loops = loopsIn(cards, helps, known, settled, wide, agrees, taken.apart);
  // The same pairs can come up in two ways, such as artifacts entering and having artifacts. What is
  // mostly a repeat waits: once the first is dealt with, what is left of it comes up by itself.
  const shown = new Set(loops.flatMap(pairsOf));
  const apart = found.filter((suggestion) => {
    const pairs = pairsOf(suggestion);
    const fresh = pairs.filter((key) => !shown.has(key));
    if (fresh.length < pairs.length * NEW_SHARE) return false;
    pairs.forEach((key) => shown.add(key));
    return true;
  });
  return [...loops, ...apart];
}

/** How much of a suggestion has to be new beside those above it. */
const NEW_SHARE = 0.5;
const pairsOf = ({ whole: { columns: [left, right] } }: Suggestion) => left.cards.flatMap((a) => right.cards.map((b) => pair(idOf(a), idOf(b))));

/** Under which ids a suggestion is dealt with, for the cards that were seen. Of cards that help each other each has its own. */
export const dealtIds = (suggestion: Suggestion, seen: ComboLock): string[] =>
  isMutual(suggestion) ? seen.columns[0].cards.map((card) => `${MUTUAL}${idOf(card)}`) : [suggestion.id];

/** What taking a card out of a suggestion says: it has no part in the theme, or doesn't help these cards and gain from them. */
export function takeOutOf(suggestion: Suggestion, card: string): TakenOut {
  const { columns } = suggestion.whole;
  const side = columns.findIndex((column) => column.cards.some((item) => idOf(item) === card));
  const beside = (columns[1 - side]?.cards ?? []).map(idOf);
  return isMutual(suggestion) ? { card, theme: LOOP, side: LOOP, beside } : { card, theme: suggestion.id, side: side === 1 ? "benefit" : "cause", beside };
}
/** What it says that the first of two cards doesn't help the second here, or that they don't help each other. */
export const takeApart = (suggestion: Suggestion, from: string, to: string): TakenOut =>
  isMutual(suggestion) ? { card: from, theme: LOOP, side: LOOP, beside: [to] } : { card: from, theme: apartIn(suggestion.id), side: "cause", beside: [to] };
/** Whether it was this suggestion the card was taken out of. */
export const takenOutOf = (suggestion: Suggestion, item: TakenOut) =>
  isMutual(suggestion) ? item.theme === LOOP && suggestion.whole.columns.some((column) => column.cards.some((card) => item.beside.includes(idOf(card)))) : item.theme === suggestion.id || apartTheme(item.theme) === suggestion.id;
/** What the suggestion it was taken out of is called. */
export const takenName = ({ theme }: TakenOut) => (theme === LOOP ? MUTUAL_NAME : THEMES.find((item) => item.id === (apartTheme(theme) ?? theme))?.name ?? apartTheme(theme) ?? theme);
const MUTUAL_NAME = "Help each other";

/** Something entering and having it are one thing. There and back in those is not two different ways. */
const ONE_THING = [["landfall", "lands-matter"], ["artifact-etb", "artifacts"], ["etb", "go-wide"], ["plus1", "counter-any"]];
const sameThing = (a: string, b: string) => a === b || ONE_THING.some((both) => both.includes(a) && both.includes(b));

/**
 * Cards that feed each other in different ways. That is a synergy both ways and no more: marks don't
 * say what a turn round costs, so they can't tell whether it goes on for as long as you want.
 */
function loopsIn(cards: DeckPiece[], helps: Map<string, Set<string>>, known: Set<string>, settled: Settled, wide: Record<string, number>, agrees: Agrees, apart: (a: string, b: string) => boolean): Suggestion[] {
  const names = new Map(JOINED.map((theme) => [theme.id, theme.name]));
  const ways = (a: string, b: string) => [...(helps.get(`${a}>${b}`) ?? [])];
  const used = new Set<string>();
  /** How many of the two ways their text bears out. */
  const borne = (a: string, b: string) => Number(agrees(a, b)) + Number(agrees(b, a));
  const loops = cards
    .map(({ card }) => {
      const id = idOf(card);
      const done = (one: string, other: string) => settled[`${MUTUAL}${one}`]?.includes(other);
      const others = cards.filter((other) => {
        const there = idOf(other.card);
        if (there === id || done(id, there) || done(there, id) || known.has(pair(id, there)) || apart(id, there)) return false;
        const back = ways(there, id);
        return ways(id, there).some((way) => back.some((other) => !sameThing(way, other)));
      }).sort((a, b) => borne(id, idOf(b.card)) - borne(id, idOf(a.card)));
      const rare = (list: string[]) => Math.max(0, ...list.map(rarityOf));
      return { card, id, others: others.map((other) => other.card), borne: others.length ? borne(id, idOf(others[0].card)) : 0, rare: Math.max(0, ...others.map((other) => rare(ways(id, idOf(other.card))) + rare(ways(idOf(other.card), id)))) };
    })
    .filter((loop) => loop.others.length > 0)
    .sort((a, b) => b.borne - a.borne || b.rare - a.rare || b.others.length - a.others.length || a.card.name.localeCompare(b.card.name));
  const found: Suggestion[] = [];
  const held = new Set<string>();
  const seen = new Set<string>();
  for (const { card, id, others } of loops) {
    if (found.length === LOOPS) break;
    if (held.has(id)) continue;
    let right = others.filter((other) => !used.has(pair(id, idOf(other))));
    if (!right.length) continue;
    // Cards that do the same with the same others belong in one, as long as each works with each.
    const left = [card];
    for (const next of loops) {
      if (next.id === id || held.has(next.id) || right.some((other) => idOf(other) === next.id)) continue;
      const theirs = new Set(next.others.map(idOf));
      const both = right.filter((other) => theirs.has(idOf(other)) && !used.has(pair(next.id, idOf(other))));
      if (both.length * (left.length + 1) <= right.length * left.length) continue;
      left.push(next.card);
      right = both;
    }
    // Mostly cards from the ones above, in another order: it waits until those are dealt with.
    const all = [...left, ...right].map(idOf);
    if (all.filter((one) => seen.has(one)).length > all.length / 2) continue;
    for (const one of all) seen.add(one);
    for (const one of left) {
      held.add(idOf(one));
      for (const other of right) used.add(pair(idOf(one), idOf(other)));
    }
    const side = wide[`${MUTUAL}${id}`] ?? SIDE;
    const shown = [left.slice(0, side), right.slice(0, side)];
    const say = (list: string[]) => [...new Set(list)].map((way) => names.get(way)).join(", ");
    const loop = (sides: ComboCard[][]) => guess(`${MUTUAL}${id}`, MUTUAL_NAME, "synergy", sides.map((cards): [string, ComboCard[]] => ["", cards]));
    const why = (own: ComboCard[], across: ComboCard[]) => own.map((one) => [idOf(one), say(across.flatMap((other) => ways(idOf(one), idOf(other))))]);
    found.push({
      id: `${MUTUAL}${id}`,
      combo: loop(shown),
      whole: loop([left, right]),
      why: Object.fromEntries([...why(shown[0], shown[1]), ...why(shown[1], shown[0])]),
      marks: {},
      more: [...left.slice(side), ...right.slice(side)],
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

/** The same with the pairs that don't go together left out of it. */
function withoutPairs(link: ComboLock, parted: (from: string, to: string) => boolean): ComboLock {
  const [left, right] = link.columns;
  const pairs = left.cards.flatMap((a) => right.cards.map((b) => ({ a: idOf(a), b: idOf(b) })));
  const links = pairs.filter(({ a, b }) => !parted(a, b));
  return links.length === pairs.length ? link : { ...link, links };
}

/** A link kept from this theme before. */
const isThemeLink = (link: ComboLock, name: string) =>
  link.kind === "synergy" && link.name === name && link.columns.length === 2 && [[FEEDS, GAINS], EARLIER].some((names) => link.columns.every((part, i) => part.label === names[i]));

/** The person's own link with a suggestion's cards in it as well. Pairs of cards it had already stay as they were. */
export function joinTheme(link: ComboLock, suggested: ComboLock): ComboLock {
  const had = new Set(link.columns.flatMap((column) => column.cards.map(idOf)));
  const columns = link.columns.map((column, i) => ({ ...column, cards: [...column.cards, ...(suggested.columns[i]?.cards ?? []).filter((card) => !had.has(idOf(card)))] }));
  const next = { ...link, columns, updated_at: new Date().toISOString() };
  if (!link.links && !suggested.links) return next;
  const offered = new Set(suggested.columns.flatMap((column) => column.cards.map(idOf)));
  const [own, others] = [worksIn(link), worksIn(suggested)];
  return withoutPairs({ ...next, links: undefined }, (a, b) => (had.has(a) && had.has(b) ? !own(a, b) : offered.has(a) && offered.has(b) && !others(a, b)));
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

/** The marks that put a card on a side of a theme. */
export const marksOn = (theme: Theme, side: "cause" | "benefit") => (side === "cause" ? feedsOf(theme) : [...theme.gains, ...(theme.wants ?? [])]);

/** What a deck page knows about them. */
export type DeckSuggestions = {
  on: boolean;
  list: Suggestion[];
  total: number;
  loading: boolean;
  toggle: () => void;
};
