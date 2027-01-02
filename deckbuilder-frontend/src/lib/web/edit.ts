import { choicesOf, toggleLink, type ComboCard, type ComboColumn, type ComboLock } from "../combos";
import { addToDraft, applyDraft, draftOf, guessKind, guessOutcome, kindOf, removeFromDraft, roleOf, type LinkDraft } from "../links";
import { waysOf, worksIn } from "../ways";
import { shortName } from "./graph";

/** What a card that is dropped on the map, or put there with a tap, does to a link. */
export type Step =
  | { do: "new" }
  /** A new link with the same result as the ones in this bubble. */
  | { do: "way"; name: string }
  | { do: "out" }
  /** A part of its own: needed as well. */
  | { do: "part" }
  /** Another choice beside this card. */
  | { do: "beside"; card: string }
  /** Only enough with this card, as a pair (or more) that stands in for the other choices there. */
  | { do: "join"; card: string }
  /** Goes with this card, which it was said not to. */
  | { do: "pair"; card: string }
  /** Was a choice beside this card, and is needed with it now. */
  | { do: "both"; card: string };

/** `cards` are the ones on the map that it is about, and `links` what it changes where a bubble holds several. */
export type Plan = { step: Step; says: string; cards: string[]; links?: string[]; /** What the other half of the card would do. */ other?: string } | { blocked: string };

/** A place in a bubble: on a card, or else beside the nearest one. */
export type Inside = { card?: string; near?: string; /** On the half of the card that means together with it, and not instead of it. */ with?: boolean };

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
export function planIn(combo: ComboLock, card: ComboCard, { card: onto, near, with: together }: Inside): Plan | null {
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
  const pairing = together && onto && onto !== id ? pairPlan() : null;
  if (pairing) return pairing;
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

  /** Together with the card: as one choice where there are others, and else as a part of its own. */
  function pairPlan(): Plan | null {
    const there = partWith(combo, onto!);
    if (!there) return null;
    const choices = choicesOf(there).map((choice) => choice.map(idOf).filter((one) => one !== id)).filter((choice) => choice.length);
    const mates = choices.find((choice) => choice.includes(onto!))!;
    if (choicesOf(there).some((choice) => [id, onto!].every((one) => choice.some((item) => idOf(item) === one)))) return null;
    if (choices.length < 2) return own || sides ? null : { step: { do: "part" }, says: `Needed with ${nameOf(onto!)}`, cards: [onto!] };
    // Coming from another part, it must leave two parts behind.
    if (own && own !== there && own.cards.length < 2 && parts.length < 3) return null;
    const rest = choices.filter((choice) => choice !== mates).map((choice) => choice.map(nameOf).join(" and "));
    return { step: { do: "join", card: onto! }, says: `Together with ${mates.map(nameOf).join(" and ")}, instead of ${rest.length > 2 ? "the others" : rest.join(" or ")}`, cards: mates };
  }
}

/** With what the other half of the card would do, where the two halves differ. */
export function bothHalves(plan: (at: Inside) => Plan | null, at: Inside): Plan | null {
  const made = plan(at);
  if (!at.card) return made;
  const other = plan({ ...at, with: !at.with });
  const differ = made && other && "step" in made && "step" in other && made.step.do !== other.step.do;
  return differ ? { ...made, other: other.says } : made;
}

/**
 * The same for a bubble that holds several combos with one result. On a card it is about every combo
 * with that card, and on a line about the combo that the line is. Anywhere else it starts another way to
 * the result, or goes into the one that was started and has a single card.
 */
export function planAmong(combos: ComboLock[], card: ComboCard, { card: onto, with: together, tie, own }: Inside & { tie?: string[]; /** It was picked up in this same bubble. */ own?: boolean }): Plan | null {
  const id = idOf(card);
  const has = (combo: ComboLock, other: string) => Boolean(partWith(combo, other));
  const alone = (combo: ComboLock) => partsOf(combo).length === 1;
  const shorts = (combo: ComboLock) => partsOf(combo).map((part) => shortName(part.cards[0].name)).join(" and ");
  const join = (into: ComboLock[]): Plan => ({ step: { do: "part" }, says: `Needed with ${shorts(into[0])}${into.length > 1 ? `, in ${into.length} combos` : ""}`, cards: partsOf(into[0]).flatMap((part) => part.cards.map(idOf)), links: into.map((combo) => combo.id) });
  if (onto) {
    if (onto === id) return null;
    // Where both are in it already comes first: that is what pulling one onto the other is about.
    const with_ = combos.filter((combo) => has(combo, onto)).sort((a, b) => Number(has(b, id)) - Number(has(a, id)));
    const single = with_.filter((combo) => alone(combo) && !has(combo, id));
    if (single.length) return join(single);
    const plans = with_.flatMap((combo) => {
      const plan = planIn(combo, card, { card: onto, with: together });
      return plan && "step" in plan ? [{ combo, plan }] : [];
    });
    const same = plans.filter(({ plan }) => plan.step.do === plans[0].plan.step.do);
    if (!same.length) return null;
    const { plan } = same[0];
    return { ...plan, says: plan.says + (same.length > 1 ? `, in ${same.length} combos` : ""), links: same.map(({ combo }) => combo.id) };
  }
  if (tie) {
    const into = combos.filter((combo) => tie.includes(combo.id) && !has(combo, id));
    return into.length ? join(into) : null;
  }
  if (own) return null;
  const started = combos.filter((combo) => alone(combo) && !has(combo, id));
  const name = combos[0].name.trim();
  return started.length === 1 ? join(started) : { step: { do: "way", name }, says: `Another way to ${name}`, cards: [] };
}

const redo = (combo: ComboLock, change: (draft: LinkDraft) => LinkDraft) => applyDraft(change(draftOf(combo)), combo);
const without = (combo: ComboLock, id: string) => {
  const part = partWith(combo, id);
  return part ? redo(combo, (draft) => removeFromDraft(draft, part.id, id)) : combo;
};

/** The link after a step. Taken out first and then put in, so a card that moves is paired like a new one. */
export function applyStep(combo: ComboLock, step: Step, card: ComboCard): ComboLock {
  const id = idOf(card);
  if (step.do === "new" || step.do === "way") return combo;
  if (step.do === "out") return without(combo, id);
  if (step.do === "pair") return worksIn(combo)(id, step.card) ? combo : toggleLink(combo, card.oracle_id, realId(combo, step.card));
  const rest = without(combo, id);
  if (step.do === "join") return redo(rest, (draft) => addToDraft({ ...draft, joinTo: step.card }, card));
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
export const firstOf = (card: ComboCard, name = ""): ComboLock => ({
  id: `cmb-${crypto.randomUUID()}`,
  name,
  columns: [{ id: `col-${crypto.randomUUID()}`, label: "", face: 0, cards: [card] } satisfies ComboColumn],
  updated_at: "",
});

/**
 * A new link as it is first saved: what it is follows from what the person says happens, as in the link
 * maker, or from a combo of theirs that they gave the same result.
 */
export function settled(combo: ComboLock, like?: ComboLock): ComboLock {
  const next: ComboLock = { ...combo, name: combo.name.trim(), kind: like ? "combo" : guessKind(combo.name), updated_at: new Date().toISOString() };
  const outcome = like?.outcome ?? guessOutcome(combo.name);
  if (outcome) next.outcome = outcome;
  else delete next.outcome;
  return next;
}

