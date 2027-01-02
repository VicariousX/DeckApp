/** Cards a person took out of suggestions, because the marks on them were wrong there. */

/** Stands for the suggestions of cards that help each other, which are about pairs and not about one theme. */
export const LOOP = "loop";

export type TakenOut = {
  /** Oracle id, in small letters. */
  card: string;
  theme: string;
  /** What it was there as. */
  side: "cause" | "benefit" | typeof LOOP;
  /** The cards it was put beside. In a loop, only these are kept apart from it. */
  beside: string[];
};

/** How many of the cards beside it are worth keeping. */
const BESIDE = 60;

export const takenKey = ({ card, theme }: Pick<TakenOut, "card" | "theme">) => `${theme} ${card}`;

/** The list with one more. Taken out of a second loop, a card stays apart from the cards of the first as well. */
export function withTaken(list: TakenOut[], next: TakenOut): TakenOut[] {
  const was = list.find((item) => takenKey(item) === takenKey(next));
  const beside = [...new Set([...next.beside, ...(next.theme === LOOP ? was?.beside ?? [] : [])])].slice(0, BESIDE);
  return [...list.filter((item) => item !== was), { ...next, beside }];
}

/** Whether a card was taken out of a theme, and whether two were taken apart. */
export function takenFrom(list: TakenOut[]) {
  const themes = new Set(list.filter((item) => item.theme !== LOOP).map(takenKey));
  const apart = new Set(list.filter((item) => item.theme === LOOP).flatMap((item) => item.beside.flatMap((other) => [`${item.card} ${other}`, `${other} ${item.card}`])));
  return {
    theme: (theme: string, card: string) => themes.has(`${theme} ${card}`),
    apart: (a: string, b: string) => apart.has(`${a} ${b}`),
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
