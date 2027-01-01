import {
  choicesOf,
  linksForNewCard,
  newColumn,
  normalizeLink,
  pairKey,
  pruneLinks,
  type ComboCard,
  type ComboColumn,
  type ComboKind,
  type ComboLock,
  type ComboOutcome,
} from "./combos";
import { mostParts, worksIn } from "./ways";

export const ROLES = [
  "Engine", "Untapper", "Mana source", "Sacrifice outlet", "Token maker", "Payoff", "Copier",
  "Tutor", "Setup", "Gives haste", "Protection", "Card draw", "Power boost",
];

export const RESULTS: Record<ComboKind, string[]> = {
  combo: ["Infinite mana", "Infinite damage", "Infinite attackers", "Wins the game"],
  synergy: ["Draws cards", "Makes mana", "Damage", "Protects it", "Finds the piece", "Bigger creatures"],
};

/** Offered as more payoffs of one combo. */
export const PAYOFFS = ["Infinite mana", "Infinite damage", "Infinite lifegain", "Infinite lifeloss", "Infinite card draw", "Infinite tokens", "Infinite mill", "Infinite turns"];

export const OUTCOMES: Record<ComboOutcome, string> = { win: "Wins the game", repeat: "As much as you want" };

const oracleOf = (card: { oracle_id: string }) => card.oracle_id.toLowerCase();

export const kindOf = (combo: ComboLock): ComboKind => combo.kind ?? "combo";

/** The role people gave a part. "Piece A" and the like were filled in by the app, so they say nothing. */
export function roleOf(column: ComboColumn): string {
  const label = (column.label ?? "").trim();
  return /^piece [a-z]$/i.test(label) ? "" : label;
}

/** The outcome that a result names, if it names one that makes a combo. */
export function guessOutcome(result: string): ComboOutcome | undefined {
  if (/\binfinite(ly)?\b|\bendless(ly)?\b|\bunlimited\b|\barbitrar(y|ily)\b|\bas (much|many|often) as you (want|like)\b/i.test(result)) return "repeat";
  return /\bwins?\b(?! (more|a clash|the flip|the coin))/i.test(result) ? "win" : undefined;
}

export const guessKind = (result: string): ComboKind => (guessOutcome(result) ? "combo" : "synergy");

export const payoffsOf = (combo: ComboLock): string[] => (kindOf(combo) === "combo" ? combo.payoffs ?? [] : []);

/** A payoff as it is compared: "Infinite life gain" and "infinite lifegain" are one. */
export const payoffKey = (text: string) => text.trim().toLowerCase().replace(/\blife[ -](?=gain|loss)/g, "life");

/** These payoffs and the new ones, each once, without the one the combo is named for. */
export function addPayoffs(have: string[], more: string[], name: string): string[] {
  const seen = new Set([payoffKey(name)]);
  return [...have, ...more].map((text) => text.trim()).filter((text) => {
    const key = payoffKey(text);
    return Boolean(key) && !seen.has(key) && Boolean(seen.add(key));
  });
}

export const outcomeOf = (combo: ComboLock): ComboOutcome | undefined =>
  kindOf(combo) === "combo" ? combo.outcome ?? guessOutcome(combo.name) : undefined;

/* ---------- a link against a deck ---------- */

export type LinkPartCard = {
  card: ComboCard;
  inDeck: boolean;
  /** With it, and any cards it needs beside it, the deck has one part more. */
  helps: boolean;
};

export type LinkPart = {
  id: string;
  role: string;
  /** Any one of these is enough, with every card in it. */
  choices: LinkPartCard[][];
  cards: LinkPartCard[];
  filled: boolean;
};

export type DeckLink = {
  combo: ComboLock;
  parts: LinkPart[];
  have: number;
  need: number;
  ready: boolean;
};

/** The deck holds something for every part. When the link still isn't ready, those don't go together. */
export const partsAreIn = (link: DeckLink) => link.parts.every((part) => part.choices.some((choice) => choice.every((item) => item.inDeck)));

/**
 * Counts parts, not cards: "one of these four" is one thing to have. Cards that don't go together
 * don't count together either.
 */
export function linkInDeck(combo: ComboLock, inDeck: ReadonlySet<string>): DeckLink {
  const works = worksIn(combo);
  const columns = combo.columns.filter((column) => column.cards.length > 0);
  const hands = columns.map((column) => choicesOf(column).map((choice) => choice.map(oracleOf)).filter((ids) => ids.every((id) => inDeck.has(id))));
  const filled = mostParts(hands, works);
  const parts = columns.map((column, at) => {
    const choices = choicesOf(column).map((choice) => {
      const ids = choice.map(oracleOf);
      const short = filled.size < columns.length && !ids.every((id) => inDeck.has(id));
      const grows = short && mostParts(hands.map((hand, i) => (i === at ? [ids] : hand)), works).size > filled.size;
      return choice.map((card, i) => ({ card, inDeck: inDeck.has(ids[i]), helps: grows && !inDeck.has(ids[i]) }));
    });
    return { id: column.id, role: roleOf(column), filled: filled.has(at), choices, cards: choices.flat() };
  });
  return { combo, parts, have: filled.size, need: columns.length, ready: columns.length > 0 && filled.size === columns.length };
}

/**
 * The links that touch this deck: complete ones first, then the closest to it.
 * `fits` leaves out links whose missing parts can't be played here.
 */
export function linksForDeck(
  combos: ComboLock[],
  inDeck: ReadonlySet<string>,
  fits: (card: ComboCard) => boolean = () => true
): DeckLink[] {
  return combos
    .map((combo) => linkInDeck(combo, inDeck))
    .filter((link) => link.have > 0 && link.parts.every((part) => part.filled || part.choices.some((choice) => choice.every((item) => item.inDeck || fits(item.card)))))
    .sort(
      (a, b) =>
        Number(b.ready) - Number(a.ready) ||
        a.need - a.have - (b.need - b.have) ||
        a.combo.name.localeCompare(b.combo.name)
    );
}

export function hasCard(combo: ComboLock, oracle: string): boolean {
  return combo.columns.some((column) => column.cards.some((card) => oracleOf(card) === oracle));
}

/** How many links each card is in, by oracle id. */
export function linkCounts(combos: ComboLock[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const combo of combos) {
    const here = new Set(combo.columns.flatMap((column) => column.cards.map(oracleOf)));
    for (const oracle of here) counts.set(oracle, (counts.get(oracle) ?? 0) + 1);
  }
  return counts;
}

/* ---------- making and changing a link ---------- */

export type DraftPart = Pick<ComboColumn, "id" | "cards" | "together"> & { role: string };

export type LinkDraft = {
  /** The link being changed, or null for a new one. */
  editing: string | null;
  parts: DraftPart[];
  result: string;
  /** Null until the person picks, so it can follow what they write. */
  kind: ComboKind | null;
  /** The same, for what makes it a combo. */
  outcome: ComboOutcome | null;
  /** What else it gives, if it is a combo. */
  payoffs: string[];
  /** The part the next card is a swap for. */
  swapFor: string | null;
  /** The card, by oracle id, that the next one is needed beside. */
  joinTo: string | null;
};

const newPart = (card: ComboCard): DraftPart => ({ id: newColumn().id, role: "", cards: [card] });

export function newDraft(cards: ComboCard[] = []): LinkDraft {
  return { editing: null, parts: cards.map(newPart), result: "", kind: null, outcome: null, payoffs: [], swapFor: null, joinTo: null };
}

export function draftOf(combo: ComboLock): LinkDraft {
  return {
    editing: combo.id,
    parts: combo.columns
      .filter((column) => column.cards.length > 0)
      .map((column) => ({ id: column.id, role: roleOf(column), cards: column.cards, ...(column.together && { together: column.together }) })),
    result: combo.name,
    kind: kindOf(combo),
    outcome: combo.outcome ?? null,
    payoffs: combo.payoffs ?? [],
    swapFor: null,
    joinTo: null,
  };
}

/** The link with this card in it as well: as a swap for a part, or as a part of its own. */
export const joinDraft = (combo: ComboLock, card: ComboCard, part: string | null): LinkDraft =>
  addToDraft({ ...draftOf(combo), swapFor: part }, card);

/** Every card in these links once. */
export const cardsIn = (combos: ComboLock[]): ComboCard[] => [
  ...new Map(combos.flatMap((combo) => combo.columns).flatMap((column) => column.cards).map((card) => [oracleOf(card), card])).values(),
];

export const draftKind = (draft: LinkDraft): ComboKind => draft.kind ?? guessKind(draft.result);
export const draftOutcome = (draft: LinkDraft): ComboOutcome | undefined =>
  draftKind(draft) === "combo" ? draft.outcome ?? guessOutcome(draft.result) : undefined;

export function draftHas(draft: LinkDraft, oracle: string): boolean {
  return draft.parts.some((part) => part.cards.some((card) => oracleOf(card) === oracle));
}

export function addToDraft(draft: LinkDraft, card: ComboCard): LinkDraft {
  if (draftHas(draft, oracleOf(card))) return draft;
  const { joinTo } = draft;
  const beside = joinTo && draft.parts.find((part) => part.cards.some((item) => oracleOf(item) === joinTo));
  if (beside) {
    const groups = choicesOf(beside).map((choice) => choice.map((item) => item.oracle_id));
    const together = groups.map((ids) => (ids.some((id) => id.toLowerCase() === joinTo) ? [...ids, card.oracle_id] : ids)).filter((ids) => ids.length > 1);
    return { ...draft, swapFor: null, joinTo: null, parts: draft.parts.map((part) => (part === beside ? { ...part, cards: [...part.cards, card], together } : part)) };
  }
  const swap = draft.parts.find((part) => part.id === draft.swapFor);
  if (!swap) return { ...draft, parts: [...draft.parts, newPart(card)] };
  return {
    ...draft,
    swapFor: null,
    parts: draft.parts.map((part) => (part === swap ? { ...part, cards: [...part.cards, card] } : part)),
  };
}

/** Cards that are needed together and have nothing left to choose between are parts like any other. */
function settle(part: DraftPart): DraftPart[] {
  const choices = choicesOf(part);
  const plain = { ...part };
  delete plain.together;
  if (choices.length === 1 && choices[0].length > 1) return choices[0].map((card, i) => (i ? newPart(card) : { ...plain, cards: [card] }));
  const together = choices.filter((choice) => choice.length > 1).map((choice) => choice.map((card) => card.oracle_id));
  return [together.length ? { ...part, together } : plain];
}

export function removeFromDraft(draft: LinkDraft, partId: string, oracle: string): LinkDraft {
  const parts = draft.parts
    .flatMap((part) => (part.id === partId ? settle({ ...part, cards: part.cards.filter((card) => oracleOf(card) !== oracle) }) : part))
    .filter((part) => part.cards.length > 0);
  const swaps = parts.find((part) => part.id === draft.swapFor);
  const joins = parts.find((part) => part.cards.some((card) => oracleOf(card) === draft.joinTo));
  return { ...draft, parts, swapFor: swaps ? draft.swapFor : null, joinTo: joins && choicesOf(joins).length > 1 ? draft.joinTo : null };
}

/** A tap on a card in the deck puts it in, and a second tap takes it out. */
export function toggleInDraft(draft: LinkDraft, card: ComboCard): LinkDraft {
  const holder = draft.parts.find((part) => part.cards.some((item) => oracleOf(item) === oracleOf(card)));
  return holder ? removeFromDraft(draft, holder.id, oracleOf(card)) : addToDraft(draft, card);
}

/** What is still missing before it can be saved, or "" when it can. */
export function draftNeeds(draft: LinkDraft): string {
  if (draft.parts.length === 0) return "Add two cards to save";
  if (draft.parts.length === 1) return "Add one more card to save";
  if (!draft.result.trim()) return "Say what happens to save";
  // An older combo can still be changed without it.
  return !draft.editing && draftKind(draft) === "combo" && !draftOutcome(draft) ? "Pick how it ends to save" : "";
}

/** The link as it will be stored. Pass the current one when changing it, so nothing else in it is lost. */
export function applyDraft(draft: LinkDraft, current?: ComboLock): ComboLock {
  const before = new Map(current?.columns.map((column) => [column.id, column]));
  const columns: ComboColumn[] = draft.parts.map((part) => {
    const old = before.get(part.id);
    const label = part.role.trim();
    const next: ComboColumn = {
      ...(old ?? newColumn()),
      id: part.id,
      // "Piece A" stays as it was unless a role was given.
      label: label || (old && !roleOf(old) ? old.label : ""),
      cards: part.cards,
      face: Math.min(old?.face ?? 0, part.cards.length - 1),
    };
    if (part.together?.length) next.together = part.together;
    else delete next.together;
    return next;
  });
  const next: ComboLock = {
    ...(current ?? { id: `cmb-${crypto.randomUUID()}` }),
    name: draft.result.trim(),
    kind: draftKind(draft),
    columns,
    updated_at: new Date().toISOString(),
  };
  const outcome = draftOutcome(draft);
  if (outcome) next.outcome = outcome;
  else delete next.outcome;
  const payoffs = next.kind === "combo" ? addPayoffs([], draft.payoffs, next.name) : [];
  if (payoffs.length) next.payoffs = payoffs;
  else delete next.payoffs;
  if (!current?.links) return next;

  // Pairs were picked by hand, so keep those choices and link only the cards that are new.
  const known = new Set(current.columns.flatMap((column) => column.cards.map((card) => card.oracle_id)));
  let linked = next;
  for (const column of columns) {
    for (const card of column.cards) {
      if (!known.has(card.oracle_id)) linked = { ...linked, links: linksForNewCard(linked, card.oracle_id, column.id) };
    }
  }
  // Cards that were only enough together can have become parts of their own. They still go together.
  for (const ids of current.columns.flatMap((column) => column.together ?? [])) {
    for (const a of ids) for (const b of ids) if (a < b && !linked.links!.some((link) => pairKey(link.a, link.b) === pairKey(a, b))) linked = { ...linked, links: [...linked.links!, normalizeLink(a, b)] };
  }
  return pruneLinks(linked);
}
