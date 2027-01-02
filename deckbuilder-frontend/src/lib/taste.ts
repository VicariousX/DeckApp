import type { ComboCard, ComboLock } from "./combos";
import { apartTheme, LOOP, type TakenOut } from "./takenOut";

/**
 * What a person did with earlier suggestions, as far as it says something about the next ones. It only
 * changes the order. What they said is wrong is in takenOut.ts, and that leaves for good.
 */
export type Taste = {
  /** Themes that were kept, in any deck. */
  kept: ReadonlySet<string>;
  /** In how many decks a theme was hidden. */
  hidden: Record<string, number>;
  /** Cards that were left out of a theme when it was kept, by oracle id. */
  dropped: Record<string, string[]>;
};

export const NO_TASTE: Taste = { kept: new Set(), hidden: {}, dropped: {} };

const LIKED = 1.5;
const HID_ONCE = 0.7;
/** Hidden in this many decks and never kept, a theme goes after all others. Once can be about the deck. */
const LAST = 2;
/** As many cards with one mark have to be taken out of a theme before the others with it are doubted. */
const DOUBT = 2;

/** What a theme's strength is multiplied by, and whether it goes last. */
export function liking(taste: Taste, theme: string, linked: boolean): { factor: number; last: boolean; hiddenIn: number } {
  const hiddenIn = taste.hidden[theme] ?? 0;
  const kept = linked || taste.kept.has(theme);
  return { factor: (kept ? LIKED : 1) * HID_ONCE ** Math.min(hiddenIn, 3), last: hiddenIn >= LAST && !kept, hiddenIn };
}

type Marked = { causes: Map<string, string[]>; benefits: Map<string, string[]> };

/**
 * The marks that keep putting the wrong cards in a theme: several with it were taken out, and more than
 * the person has in their own link for that theme.
 */
export function doubtedMarks(theme: { id: string; gains: string[]; feeds: string[]; wants?: string[]; creatures?: string[] }, out: TakenOut[], { causes, benefits }: Marked, link?: ComboLock) {
  const gaining = (card: string) => [...(benefits.get(card) ?? []).filter((mark) => theme.gains.includes(mark)), ...(causes.get(card) ?? []).filter((mark) => theme.wants?.includes(mark))];
  const feeding = (card: string) => (causes.get(card) ?? []).filter((mark) => theme.feeds.includes(mark) || theme.creatures?.includes(mark));
  const doubted = (marksOf: (card: string) => string[], gone: TakenOut[], held: ComboCard[] = []) => {
    const count = new Map<string, { out: number; in: number }>();
    const add = (card: string, side: "out" | "in") => {
      for (const mark of new Set(marksOf(card))) {
        const was = count.get(mark) ?? { out: 0, in: 0 };
        count.set(mark, { ...was, [side]: was[side] + 1 });
      }
    };
    for (const item of gone) add(item.card, "out");
    for (const card of held) add(card.oracle_id.toLowerCase(), "in");
    return new Set([...count].filter(([, n]) => n.out >= DOUBT && n.out > n.in).map(([mark]) => mark));
  };
  const own = out.filter((item) => item.theme === theme.id);
  return {
    cause: doubted(feeding, own.filter((item) => item.side === "cause"), link?.columns[0].cards),
    benefit: doubted(gaining, own.filter((item) => item.side === "benefit"), link?.columns[1].cards),
  };
}

/** The cards whose marks are needed to learn from what was taken out. */
export const learnedFrom = (out: TakenOut[]) => [...new Set(out.filter((item) => item.theme !== LOOP && apartTheme(item.theme) === undefined).map((item) => item.card))];

/** The cards of a suggestion that are not in what the person made of it. */
export function leftOut(suggested: ComboLock, made: ComboLock): string[] {
  const has = new Set(made.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase())));
  return suggested.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase())).filter((card) => !has.has(card));
}
