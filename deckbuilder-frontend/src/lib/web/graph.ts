import type { ComboCard, ComboKind, ComboLock } from "../combos";
import { kindOf, linkInDeck, payoffsOf, roleOf } from "../links";
import { isFound } from "../confirmed";
import { isSuggestion } from "../suggest";
import { worksIn, type Works } from "../ways";

export type WebSlot = { id: string; role: string; note: string; cards: string[] };

export type WebLink = {
  id: string;
  combo: ComboLock;
  name: string;
  /** The name, cut to what fits on its label, and how many more payoffs there are. */
  label: string;
  kind: ComboKind;
  slots: WebSlot[];
  /** Every card once. */
  cards: string[];
  /** On a deck's web, whether the deck has every part. */
  ready: boolean;
  /** Whether two cards from different parts go together. */
  works: Works;
  /** Cards that would bring the deck closer to it. */
  helps: string[];
  /** Guessed from card marks, and not one of the person's own links. */
  suggested: boolean;
  /** Listed for the deck's own cards, and not saved by the person. */
  found: boolean;
};

export type WebCard = {
  id: string;
  card: ComboCard;
  /** What it is called where space is tight. */
  short: string;
  /** The same, broken over at most two lines. */
  lines: string[];
  /** How many of the shown links it is in. */
  degree: number;
  missing: boolean;
};

export type WebGraph = { links: WebLink[]; cards: Map<string, WebCard> };

export const hubKey = (linkId: string) => `h:${linkId}`;
export const cardKey = (oracle: string) => `c:${oracle}`;

/** A link with more cards than this leaves out the ones a deck neither has nor needs. */
const CROWD = 12;
const LINE = 15;
const LABEL = 30;

export function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** "Krenko, Mob Boss" is Krenko. A card with two faces goes by the front. */
export function shortName(name: string): string {
  return name.split(" // ")[0].split(",")[0].trim() || name;
}

export function wrapName(name: string): string[] {
  if (name.length <= LINE) return [name];
  const words = name.split(" ");
  let first = words.shift() ?? "";
  while (words.length && `${first} ${words[0]}`.length <= LINE) first += ` ${words.shift()}`;
  return words.length ? [cut(first, LINE + 3), cut(words.join(" "), LINE + 3)] : [cut(first, LINE + 3)];
}

/** Everything the web, the outline and the details read. Pass `inDeck` for the web of one deck. */
export function webGraph(combos: ComboLock[], inDeck?: ReadonlySet<string>): WebGraph {
  const cards = new Map<string, WebCard>();
  const links: WebLink[] = [];
  for (const combo of combos) {
    const deck = inDeck && linkInDeck(combo, inDeck);
    const crowded = Boolean(deck) && new Set(combo.columns.flatMap((column) => column.cards.map((card) => card.oracle_id))).size > CROWD;
    const columns = combo.columns
      .filter((column) => column.cards.length > 0)
      .map((column) => (crowded && column.cards.some((card) => inDeck!.has(card.oracle_id.toLowerCase())) ? { ...column, cards: column.cards.filter((card) => inDeck!.has(card.oracle_id.toLowerCase())) } : column));
    const slots = columns.map((column) => ({
      id: column.id,
      role: roleOf(column),
      note: column.note ?? "",
      cards: [...new Set(column.cards.map((card) => card.oracle_id.toLowerCase()))],
    }));
    if (!slots.length) continue;
    const own = [...new Set(slots.flatMap((slot) => slot.cards))];
    for (const card of columns.flatMap((column) => column.cards)) {
      const id = card.oracle_id.toLowerCase();
      if (!cards.has(id)) cards.set(id, { id, card, short: shortName(card.name), lines: [], degree: 0, missing: Boolean(inDeck && !inDeck.has(id)) });
    }
    for (const id of own) cards.get(id)!.degree += 1;
    const name = combo.name.trim() || "Untitled";
    links.push({
      id: combo.id,
      combo,
      name,
      label: cut(name, LABEL) + (payoffsOf(combo).length ? ` +${payoffsOf(combo).length}` : ""),
      kind: kindOf(combo),
      slots,
      cards: own,
      ready: !deck || deck.ready,
      works: worksIn(combo),
      suggested: isSuggestion(combo.id),
      found: isFound(combo.id),
      helps: deck ? deck.parts.flatMap((part) => part.cards.filter((item) => item.helps).map((item) => item.card.oracle_id.toLowerCase())).filter((id) => own.includes(id)) : [],
    });
  }
  // Two cards of one character need their whole names.
  const same = new Map<string, number>();
  for (const card of cards.values()) same.set(card.short, (same.get(card.short) ?? 0) + 1);
  for (const card of cards.values()) {
    if (same.get(card.short)! > 1) card.short = card.card.name.split(" // ")[0];
    card.lines = wrapName(card.short);
  }
  return { links, cards };
}

export const linksOf = (graph: WebGraph, card: string) =>
  graph.links
    .filter((link) => link.cards.includes(card))
    .sort((a, b) => Number(a.suggested) - Number(b.suggested) || Number(b.kind === "combo") - Number(a.kind === "combo"));

export const slotOf = (link: WebLink, card: string) => link.slots.find((slot) => slot.cards.includes(card));

/** Cards shown around the picked one that don't go with it. */
export function clashesOf(graph: WebGraph, focus: { link?: string; card?: string } | null): Set<string> {
  const card = focus?.card;
  if (!card) return new Set();
  const links = linksOf(graph, card).filter((link) => !focus.link || link.id === focus.link);
  const good = new Set(links.flatMap((link) => {
    const own = slotOf(link, card)!;
    return [...own.cards, ...link.cards.filter((id) => link.works(id, card))];
  }));
  return new Set(links.flatMap((link) => link.cards).filter((id) => !good.has(id)));
}
