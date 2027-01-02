/** What a person said is wrong in suggestions: a card that has no part in a theme, or two cards that don't go together in it. */

/** Stands for the suggestions of cards that help each other, which are about pairs and not about one theme. */
export const LOOP = "loop";
/** Before a theme when it is about pairs in it: the card causes it, and only the ones in `beside` don't benefit from that. */
const APART = "apart:";
export const apartIn = (theme: string) => APART + theme;
/** The theme that pairs were taken apart in, if that is what it is about. */
export const apartTheme = (theme: string) => (theme.startsWith(APART) ? theme.slice(APART.length) : undefined);
/** Whether it is about the cards beside it, and not about all of a theme. */
export const isAboutPairs = ({ theme }: Pick<TakenOut, "theme">) => theme === LOOP || apartTheme(theme) !== undefined;

export type TakenOut = {
  /** Oracle id, in small letters. */
  card: string;
  theme: string;
  /** What it was there as. */
  side: "cause" | "benefit" | typeof LOOP;
  /** The cards it was put beside. Where it is about pairs, only these are kept apart from it. */
  beside: string[];
};

/** How many of the cards beside it are worth keeping. */
const BESIDE = 60;

export const takenKey = ({ card, theme }: Pick<TakenOut, "card" | "theme">) => `${theme} ${card}`;

/** The list with one more. Where it is about pairs, a card stays apart from the earlier ones as well. */
export function withTaken(list: TakenOut[], next: TakenOut): TakenOut[] {
  const was = list.find((item) => takenKey(item) === takenKey(next));
  const beside = [...new Set([...next.beside, ...(isAboutPairs(next) ? was?.beside ?? [] : [])])].slice(0, BESIDE);
  return [...list.filter((item) => item !== was), { ...next, beside }];
}

/** Whether a card was taken out of a theme, and whether two were taken apart. */
export function takenFrom(list: TakenOut[]) {
  const themes = new Set(list.filter((item) => !isAboutPairs(item)).map(takenKey));
  const pairs = new Set(list.filter((item) => apartTheme(item.theme) !== undefined).flatMap((item) => item.beside.map((other) => `${takenKey(item)} ${other}`)));
  const apart = new Set(list.filter((item) => item.theme === LOOP).flatMap((item) => item.beside.flatMap((other) => [`${item.card} ${other}`, `${other} ${item.card}`])));
  return {
    theme: (theme: string, card: string) => themes.has(`${theme} ${card}`),
    apart: (a: string, b: string) => apart.has(`${a} ${b}`),
    /** Whether the person said that in this theme the first doesn't help the second. */
    pair: (theme: string, from: string, to: string) => pairs.has(`${apartIn(theme)} ${from} ${to}`),
  };
}

/** Read from the browser or the account, where anything may be. */
export function readTaken(raw: unknown): TakenOut[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item: Partial<TakenOut> | null) =>
    item && typeof item.card === "string" && typeof item.theme === "string" && (item.side === "cause" || item.side === "benefit" || item.side === LOOP)
      ? [{ card: item.card, theme: item.theme, side: item.side, beside: Array.isArray(item.beside) ? item.beside.filter((id) => typeof id === "string") : [] }]
      : []
  );
}
