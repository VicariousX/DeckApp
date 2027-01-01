import type { ComboCard, ComboLock } from "./combos";
import { linkInDeck } from "./links";
import { mechanicById } from "./mechanics/catalog";
import { PICKABLE, THEMES, feedsBy, feedsOf, idOf, knownPairs, pair, readMarks, typePattern, type Theme } from "./suggest";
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
  /** The mechanics it benefits from and causes, by id: the person's marks, or a guess from its cards. */
  gainsFrom: string[];
  feedsInto: string[];
  /** What its cards suggest, whatever the person said. */
  guess: { gains: string[]; feeds: string[] };
};

const FINDERS = new Set(["tutor", "transmute", "transfigure"]);
/** A tutor with one of these finds lands. */
const LAND_FINDERS = new Set(["ramp", "conditional-ramp", "mana-fixing", "fetch", "lands-matter"]);

export const themeName = (id: string) => PICKABLE.find((theme) => theme.id === id)?.name ?? id;

/** The theme meant by what someone typed: its whole name, or on Enter the first that has it. */
export function themeNamed(text: string, near = false): string | undefined {
  const q = text.trim().toLowerCase();
  if (!q) return undefined;
  const open = PICKABLE.filter((theme) => !theme.retired);
  return (open.find((theme) => theme.name.toLowerCase() === q) ?? (near ? open.find((theme) => theme.name.toLowerCase().includes(q)) : undefined))?.id;
}

/** The mechanic meant by a mark on a combo. The first ones made held a theme's id instead. */
function mechanicOf(id: string, side: "gains" | "feeds"): string | undefined {
  if (mechanicById(id)) return id;
  const theme = THEMES.find((item) => item.id === id);
  return side === "gains" && theme?.gains.length ? theme.gains[0] : theme?.creatures?.[0] ?? theme?.feeds[0];
}

/** The marks on a combo, read the way a card's are: which mechanics it benefits from and which it causes. */
export function marksOn(combo: Pick<ComboLock, "gains" | "feeds">) {
  const clean = (side: "gains" | "feeds") => combo[side] && [...new Set(combo[side].map((id) => mechanicOf(id, side)).filter((id): id is string => Boolean(id)))];
  return { gains: clean("gains"), feeds: clean("feeds") };
}

/** The themes a card, or a combo, is in through the mechanics it benefits from or causes. */
const themesBy = (side: "gains" | "feeds", ids: string[]) => PICKABLE.filter((theme) => (side === "gains" ? theme.gains : feedsOf(theme)).some((id) => ids.includes(id)));

/** Who works with something that has these marks, or takes part in a theme. */
export function partIn(marks: CommunityMark[]) {
  const { causes, benefits, read } = readMarks(marks);
  const feeder = (themes: Theme[]) => {
    const parts = themes.map(read);
    return (card: ComboCard) => parts.some((part) => { const { feed, typed } = part(card); return Boolean(feed) || typed; });
  };
  const gainer = (themes: Theme[]) => {
    const parts = themes.map(read);
    return (card: ComboCard) => parts.some((part) => Boolean(part(card).gain));
  };
  return {
    causes, benefits, read, feeder, gainer,
    /** Cards that cause what it benefits from. */
    helps: (benefits: string[]) => feeder(themesBy("gains", benefits)),
    /** Cards that benefit from what it causes. */
    rewards: (causes: string[]) => gainer(themesBy("feeds", causes)),
  };
}

export type MarkedCombo = { combo: ComboLock; /** How many of its parts the deck lacks. */ missing: number };

/** The combos marked as causing a theme or benefiting from it. One the deck has a single part of isn't its combo yet. */
export function combosIn(theme: string, mine: ComboLock[], cards: ComboCard[]): { feeds: MarkedCombo[]; gains: MarkedCombo[] } {
  const inDeck = new Set(cards.map(idOf));
  const about = PICKABLE.find((item) => item.id === theme);
  const near = mine
    .filter((combo) => combo.feeds?.length || combo.gains?.length)
    .map((combo) => ({ combo, said: marksOn(combo), link: linkInDeck(combo, inDeck) }))
    .filter(({ link }) => link.ready || link.have > 1)
    .sort((a, b) => a.link.need - a.link.have - (b.link.need - b.link.have) || a.combo.name.localeCompare(b.combo.name));
  const on = (side: "feeds" | "gains") =>
    near.filter(({ said }) => about && said[side]?.some((id) => (side === "gains" ? about.gains : feedsOf(about)).includes(id))).map(({ combo, link }) => ({ combo, missing: link.need - link.have }));
  return { feeds: on("feeds"), gains: on("gains") };
}

export function comboPlan(cards: ComboCard[], marks: CommunityMark[], combo: ComboLock, mine: ComboLock[] = []): ComboPlan {
  const all = [...new Map(cards.map((card) => [idOf(card), card])).values()];
  const list = all.filter((card) => !/\bLand\b/.test(card.type_line));
  const own = new Set(combo.columns.flatMap((column) => column.cards.map(idOf)));
  const pieces = all.filter((card) => own.has(idOf(card)));
  const { causes, benefits, read, helps, rewards } = partIn(marks);

  // Only mechanics that something else in the deck answers, or the guess is a long list of no use here.
  const others = list.filter((card) => !own.has(idOf(card)));
  const has = (of: Map<string, string[]>) => [...new Set(pieces.flatMap((card) => of.get(idOf(card)) ?? []))].filter((id) => mechanicById(id));
  const caused = has(causes);
  const wanted = THEMES.filter((theme) => theme.wants?.some((id) => caused.includes(id))).map((theme) => theme.feeds[0]);
  const inTheme = (id: string) => THEMES.some((theme) => theme.gains.includes(id) || feedsOf(theme).includes(id));
  // A mark counts here only where it does on the piece that has it, so sacrificing a Treasure rewards no death trigger.
  const causing = (id: string) => pieces.some((card) => causes.get(idOf(card))?.includes(id) && THEMES.some((theme) => feedsBy(theme, card, id)));
  const guess = {
    gains: [...new Set([...has(benefits), ...wanted])].filter((id) => inTheme(id) && others.some(helps([id]))),
    feeds: caused.filter((id) => causing(id) && others.some(rewards([id]))),
  };
  const said = marksOn(combo);
  const gainsFrom = said.gains ?? guess.gains;
  const feedsInto = said.feeds ?? guess.feeds;
  const feedsIt = helps(gainsFrom);
  const gainsByIt = rewards(feedsInto);
  const known = knownPairs(mine.filter((link) => link.id !== combo.id));

  // A tutor that cares about a type (Goblin Matron) can't be counted on for a combo with no such card,
  // and one that ramps or fixes mana finds lands.
  const typed = THEMES.filter((theme) => theme.type).map((theme) => ({ part: read(theme), type: typePattern(theme.type!) }));
  const mayFind = (card: ComboCard) => {
    const does = causes.get(idOf(card)) ?? [];
    if (!does.some((mark) => FINDERS.has(mark))) return false;
    if (does.some((mark) => LAND_FINDERS.has(mark)) && !pieces.some((piece) => /\bLand\b/.test(piece.type_line))) return false;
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
  const themes = PICKABLE.filter((item) => item.id === theme);
  const [feeding, gaining] = [feeder(themes), gainer(themes)];
  const gains = list.filter(gaining);
  const feeds = list.filter((card) => !gaining(card) && feeding(card));
  const helping = gains.length + feeds.length;
  return { feeds, gains, helping, cards: list.length, share: list.length ? Math.round((helping / list.length) * 100) : 0 };
}
