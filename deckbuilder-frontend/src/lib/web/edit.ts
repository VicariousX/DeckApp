import { choicesOf, toggleLink, type ComboCard, type ComboColumn, type ComboLock } from "../combos";
import { addToDraft, applyDraft, draftOf, guessKind, guessOutcome, kindOf, removeFromDraft, roleOf, type LinkDraft } from "../links";
import { waysOf, worksIn } from "../ways";
import { shortName } from "./graph";

/** What a card that is dropped on the map, or put there with a tap, does to a link. */
export type Step =
  | { do: "new" }
  | { do: "out" }
  /** A part of its own: needed as well. */
  | { do: "part" }
  /** Another choice beside this card. */
  | { do: "beside"; card: string }
  /** Goes with this card, which it was said not to. */
  | { do: "pair"; card: string }
  /** Was a choice beside this card, and is needed with it now. */
  | { do: "both"; card: string };

/** `cards` are the ones on the map that it is about. */
export type Plan = { step: Step; says: string; cards: string[] } | { blocked: string };

/** A place in a bubble: on a card, or else beside the nearest one. */
export type Inside = { card?: string; near?: string };

const idOf = (card: ComboCard) => card.oracle_id.toLowerCase();
const partWith = (combo: ComboLock, id: string) => combo.columns.find((part) => part.cards.some((card) => idOf(card) === id));
const partsOf = (combo: ComboLock) => combo.columns.filter((part) => part.cards.length > 0);
const named = (combo: ComboLock) => combo.name.trim() || "this link";

/** Enough to be kept: two parts, and what happens. */
export const isWhole = (combo: ComboLock) => partsOf(combo).length > 1 && Boolean(combo.name.trim());

/** What a link that can't be kept yet still needs. */
export const stillNeeds = (combo: ComboLock) => (partsOf(combo).length < 2 ? "Add one more card to save" : combo.name.trim() ? "" : "Say what happens to save");

export const takeOutPlan = (combo: ComboLock): Plan => ({ step: { do: "out" }, says: `Take out of ${named(combo)}`, cards: [] });

/** What putting this card at this place in a link would do, or null for nothing. */
export function planIn(combo: ComboLock, card: ComboCard, { card: onto, near }: Inside): Plan | null {
  const id = idOf(card);
  const parts = partsOf(combo);
  const nameOf = (other: string) => shortName(parts.flatMap((part) => part.cards).find((item) => idOf(item) === other)!.name);
  // The two sides of a synergy are what helps and what is helped, so a third part would be something else.
  const sides = kindOf(combo) === "synergy" && parts.length > 1;
  const beside = (other: string): Plan => {
    const part = partWith(combo, other)!;
    const role = sides ? roleOf(part) : "";
    return { step: { do: "beside", card: other }, says: sides ? `${role ? `${role}, beside` : "Beside"} ${nameOf(other)}` : `Or, instead of ${nameOf(other)}`, cards: part.cards.map(idOf) };
  };

  const own = partWith(combo, id);
  if (!own) {
    const other = onto ?? (sides ? near : undefined);
    return other && partWith(combo, other) ? beside(other) : { step: { do: "part" }, says: combo.name.trim() ? `Also needed for ${combo.name.trim()}` : "Needed as well", cards: [] };
  }
  if (!onto || onto === id) return null;
  const there = partWith(combo, onto);
  if (!there) return null;
  if (there === own) {
    const already = choicesOf(own).some((choice) => choice.some((item) => idOf(item) === id) && choice.some((item) => idOf(item) === onto));
    return sides || already ? null : { step: { do: "both", card: onto }, says: `Both needed: ${nameOf(id)} and ${nameOf(onto)}`, cards: [onto] };
  }
  if (!worksIn(combo)(id, onto)) return { step: { do: "pair", card: onto }, says: `${nameOf(id)} works with ${nameOf(onto)}`, cards: [onto] };
  // It must leave two parts behind.
  return own.cards.length > 1 || parts.length > 2 ? beside(onto) : null;
}

const redo = (combo: ComboLock, change: (draft: LinkDraft) => LinkDraft) => applyDraft(change(draftOf(combo)), combo);
const without = (combo: ComboLock, id: string) => {
  const part = partWith(combo, id);
  return part ? redo(combo, (draft) => removeFromDraft(draft, part.id, id)) : combo;
};

/** The link after a step. Taken out first and then put in, so a card that moves is paired like a new one. */
export function applyStep(combo: ComboLock, step: Step, card: ComboCard): ComboLock {
  const id = idOf(card);
  if (step.do === "new") return combo;
  if (step.do === "out") return without(combo, id);
  if (step.do === "pair") return worksIn(combo)(id, step.card) ? combo : toggleLink(combo, card.oracle_id, realId(combo, step.card));
  const rest = without(combo, id);
  const swapFor = step.do === "beside" ? partWith(rest, step.card)?.id ?? null : null;
  return redo(rest, (draft) => addToDraft({ ...draft, swapFor }, card));
}

/** Pairs are kept by the id as the card has it. */
const realId = (combo: ComboLock, id: string) => combo.columns.flatMap((part) => part.cards).find((card) => idOf(card) === id)?.oracle_id ?? id;

/** The link with these cards no longer going with those, or null when that would leave no way for it to work. */
export function cutPairs(combo: ComboLock, these: string[], those: string[]): ComboLock | null {
  let next = combo;
  for (const a of these) {
    for (const b of those) {
      const [x, y] = [partWith(combo, a), partWith(combo, b)];
      if (x && y && x !== y && worksIn(next)(a, b)) next = toggleLink(next, realId(combo, a), realId(combo, b));
    }
  }
  return next !== combo && waysOf(next).length ? next : null;
}

/** A new link of one card, which waits for more. */
export const firstOf = (card: ComboCard): ComboLock => ({
  id: `cmb-${crypto.randomUUID()}`,
  name: "",
  columns: [{ id: `col-${crypto.randomUUID()}`, label: "", face: 0, cards: [card] } satisfies ComboColumn],
  updated_at: "",
});

/** A new link as it is first saved: what it is follows from what the person says happens, as in the link maker. */
export function settled(combo: ComboLock): ComboLock {
  const next: ComboLock = { ...combo, name: combo.name.trim(), kind: guessKind(combo.name), updated_at: new Date().toISOString() };
  const outcome = guessOutcome(combo.name);
  if (outcome) next.outcome = outcome;
  else delete next.outcome;
  return next;
}

