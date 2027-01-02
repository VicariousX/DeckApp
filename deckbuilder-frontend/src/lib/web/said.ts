import type { ComboLock } from "../combos";
import { THEMES, marksOn, type Suggestion } from "../suggest";
import { worksIn } from "../ways";
import type { Reasons } from "../wording/reasons";

/** What a card in a link says that helps the ones beside it, or is helped by them. */
export function saidBy(reasons: Reasons, combo: ComboLock, id: string, guess?: Suggestion): string | null {
  const at = combo.columns.findIndex((part) => part.cards.some((card) => card.oracle_id.toLowerCase() === id));
  if (at < 0) return null;
  const theme = combo.columns.length !== 2 || combo.kind !== "synergy" ? undefined : guess ? THEMES.find((item) => item.id === guess.id) : THEMES.find((item) => item.name === combo.name);
  const side = at === 0 ? "cause" : "benefit";
  if (theme) return reasons.line(id, theme.id, side, guess ? (guess.marks[id] ? [guess.marks[id]] : []) : marksOn(theme, side));
  const works = worksIn(combo);
  const others = combo.columns.flatMap((part, i) => (i === at ? [] : part.cards.map((card) => card.oracle_id.toLowerCase()))).filter((other) => works(id, other));
  const gives = () => others.map((other) => reasons.because(id, other)?.from).find(Boolean);
  const wants = () => others.map((other) => reasons.because(other, id)?.to).find(Boolean);
  return (at === 0 ? gives() ?? wants() : wants() ?? gives()) ?? reasons.only(id);
}
