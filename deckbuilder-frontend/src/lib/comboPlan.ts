import type { ComboCard, ComboLock } from "./combos";
import { linkInDeck } from "./links";
import { PICKABLE, THEMES, idOf, knownPairs, pair, readMarks } from "./suggest";
import type { CommunityMark } from "./synergy/engine";

/** What a deck built around one combo does for it. */
export type ComboPlan = {
  /** Every part of it is in the deck. */
  ready: boolean;
  /** Nonland cards, and how many of them help make it happen. */
  cards: number;
  helping: number;
  share: number;
  pieces: ComboCard[];
  finds: ComboCard[];
  linked: ComboCard[];
  feeds: ComboCard[];
  /** Better once it happens. They don't make it happen, so they are not in the share. */
  payoffs: ComboCard[];
  /** The themes it gains from and feeds, by id: the person's marks, or a guess from its cards. */
  gainsFrom: string[];
  feedsInto: string[];
  /** What its cards suggest, whatever the person said. */
  guess: { gains: string[]; feeds: string[] };
};

const FINDERS = new Set(["tutor", "transmute", "transfigure"]);

export const themeName = (id: string) => PICKABLE.find((theme) => theme.id === id)?.name ?? id;

/** The theme meant by what someone typed: its whole name, or on Enter the first that has it. */
export function themeNamed(text: string, near = false): string | undefined {
  const q = text.trim().toLowerCase();
  if (!q) return undefined;
  return (PICKABLE.find((theme) => theme.name.toLowerCase() === q) ?? (near ? PICKABLE.find((theme) => theme.name.toLowerCase().includes(q)) : undefined))?.id;
}

/** Whether a card feeds or gains from one of these themes. */
export function partIn(marks: CommunityMark[]) {
  const { causes, read } = readMarks(marks);
  const sides = (ids: string[]) => PICKABLE.filter((theme) => ids.includes(theme.id)).map(read);
  return {
    causes,
    read,
    feeder: (ids: string[]) => {
      const parts = sides(ids);
      return (card: ComboCard) => parts.some((part) => { const { feed, typed } = part(card); return Boolean(feed) || typed; });
    },
    gainer: (ids: string[]) => {
      const parts = sides(ids);
      return (card: ComboCard) => parts.some((part) => Boolean(part(card).gain));
    },
  };
}

export function comboPlan(cards: ComboCard[], marks: CommunityMark[], combo: ComboLock, mine: ComboLock[] = []): ComboPlan {
  const all = [...new Map(cards.map((card) => [idOf(card), card])).values()];
  const list = all.filter((card) => !/\bLand\b/.test(card.type_line));
  const own = new Set(combo.columns.flatMap((column) => column.cards.map(idOf)));
  const pieces = all.filter((card) => own.has(idOf(card)));
  const { causes, read, feeder, gainer } = partIn(marks);

  // Only themes that something else in the deck takes part in, or the guess is a long list of no use here.
  const guessed = (side: "gain" | "feed") =>
    THEMES.filter((theme) => {
      const part = read(theme);
      const answers = (card: ComboCard) => { const { gain, feed, typed } = part(card); return side === "gain" ? Boolean(feed) || typed : Boolean(gain); };
      return pieces.some((card) => part(card)[side]) && list.some((card) => !own.has(idOf(card)) && answers(card));
    }).map((theme) => theme.id);
  const guess = { gains: guessed("gain"), feeds: guessed("feed") };
  const gainsFrom = combo.gains ?? guess.gains;
  const feedsInto = combo.feeds ?? guess.feeds;
  const feedsIt = feeder(gainsFrom);
  const gainsByIt = gainer(feedsInto);
  const known = knownPairs(mine.filter((link) => link.id !== combo.id));

  // A tutor that cares about a type (Goblin Matron) can't be counted on for a combo with no such card,
  // and one that ramps finds lands.
  const typed = THEMES.filter((theme) => theme.type).map((theme) => ({ part: read(theme), type: new RegExp(`\\b(${theme.type})\\b`) }));
  const mayFind = (card: ComboCard) => {
    const does = causes.get(idOf(card)) ?? [];
    if (!does.some((mark) => FINDERS.has(mark))) return false;
    if (does.includes("ramp") && !pieces.some((piece) => /\bLand\b/.test(piece.type_line))) return false;
    const types = typed.filter(({ part }) => part(card).gain);
    return !types.length || types.some(({ type }) => pieces.some((piece) => type.test(piece.type_line)));
  };

  const plan = { finds: [] as ComboCard[], linked: [] as ComboCard[], feeds: [] as ComboCard[], payoffs: [] as ComboCard[] };
  for (const card of list) {
    const id = idOf(card);
    if (own.has(id)) continue;
    if (mayFind(card)) plan.finds.push(card);
    else if (feedsIt(card)) plan.feeds.push(card);
    else if (gainsByIt(card)) plan.payoffs.push(card);
    else if (pieces.some((piece) => known.has(pair(id, idOf(piece))))) plan.linked.push(card);
  }
  const helping = list.filter((card) => own.has(idOf(card))).length + plan.finds.length + plan.linked.length + plan.feeds.length;
  return {
    ...plan, pieces, gainsFrom, feedsInto, guess, helping,
    ready: linkInDeck(combo, new Set(all.map(idOf))).ready,
    cards: list.length,
    share: list.length ? Math.round((helping / list.length) * 100) : 0,
  };
}

/** The same for a deck built around a mechanic: what feeds it and what gains from it. */
export function mechanicPlan(cards: ComboCard[], marks: CommunityMark[], theme: string) {
  const list = [...new Map(cards.filter((card) => !/\bLand\b/.test(card.type_line)).map((card) => [idOf(card), card])).values()];
  const { feeder, gainer } = partIn(marks);
  const [feeding, gaining] = [feeder([theme]), gainer([theme])];
  const gains = list.filter(gaining);
  const feeds = list.filter((card) => !gaining(card) && feeding(card));
  const helping = gains.length + feeds.length;
  return { feeds, gains, helping, cards: list.length, share: list.length ? Math.round((helping / list.length) * 100) : 0 };
}
