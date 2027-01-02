import { choicesOf, type ComboCard, type ComboKind, type ComboLock } from "../combos";
import { kindOf, linkInDeck, payoffKey, payoffsOf, roleOf } from "../links";
import { isFound } from "../confirmed";
import { isSuggestion } from "../suggest";
import { worksIn, type Works } from "../ways";
import { holdsIn, leavesOf, needsOf, waysIn, type Choices, type Tree } from "./gates";

export type WebSlot = { id: string; role: string; note: string; cards: string[]; /** Any one of these is enough, with every card in it. */ choices: Choices };

export type WebLink = {
  id: string;
  combo: ComboLock;
  name: string;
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
  /** One of so many that they are drawn smaller. */
  crowd: boolean;
  missing: boolean;
};

/** One result on the web and what it takes: one link, or several combos that end in the same thing. */
export type WebOutcome = {
  /** The link's own id when there is only one. */
  id: string;
  links: WebLink[];
  name: string;
  /** The name, cut to what fits, and how many more payoffs or combos there are. */
  label: string;
  kind: ComboKind;
  suggested: boolean;
  ready: boolean;
  tree: Tree;
  /** Its branches leave from a gate of their own under the label, and not from the label. */
  sub: boolean;
  cards: string[];
};

export type WebGraph = { links: WebLink[]; outcomes: WebOutcome[]; cards: Map<string, WebCard> };

export const hubKey = (linkId: string) => `h:${linkId}`;
export const cardKey = (oracle: string) => `c:${oracle}`;

/** A link with more cards than this leaves out the ones a deck neither has nor needs. */
const CROWD = 12;
/** A web of more cards than this draws them smaller. */
const MANY = 40;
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

/** Whether an outcome's id is a result that several combos share, and not one link's. */
export const isResult = (id: string) => id.startsWith("r:");

/** Combos that say the same thing happens. Suggestions stay apart, as nobody has said they are right. */
export const resultId = (combo: ComboLock) => (kindOf(combo) === "combo" && !isSuggestion(combo.id) && combo.name.trim() ? `r:${payoffKey(combo.name)}` : combo.id);
const resultOf = (link: WebLink) => resultId(link.combo);

export const termsOf = (link: WebLink) => ({ parts: link.slots.map((slot) => slot.choices), works: link.works, picky: Boolean(link.combo.links) && !allWork(link) });
export const needs = (links: WebLink[], card?: string) => needsOf(links.map(termsOf), card);

const allWork = (link: WebLink) => link.slots.every((slot, i) => link.slots.slice(i + 1).every((other) => slot.cards.every((a) => other.cards.every((b) => link.works(a, b)))));

/** These links under one label. `tree` is for where only some of what it takes is shown. */
export function outcomeFor(links: WebLink[], tree?: Tree): WebOutcome {
  const [first] = links;
  const takes = tree ?? needs(links);
  const many = links.length > 1;
  const more = many ? ` · ${links.length} combos` : payoffsOf(first.combo).length ? ` +${payoffsOf(first.combo).length}` : "";
  return {
    id: many ? resultOf(first) : first.id,
    links,
    name: first.name,
    label: cut(first.name, LABEL) + more,
    kind: first.kind,
    suggested: first.suggested,
    ready: links.some((link) => link.ready),
    tree: takes,
    sub: Boolean(takes.op) && (takes.op === "any" || (many && !tree)),
    cards: [...new Set(links.flatMap((link) => link.cards))],
  };
}

export const linksMerge = (combos: ComboLock[]) => {
  const names = combos.filter((combo) => kindOf(combo) === "combo" && !isSuggestion(combo.id) && combo.name.trim()).map((combo) => payoffKey(combo.name));
  return new Set(names).size < names.length;
};

/** The links a card is in, by result. */
export function groupLinks(links: WebLink[], merge: boolean): WebLink[][] {
  const groups = new Map<string, WebLink[]>();
  for (const link of links) {
    const key = merge ? resultOf(link) : link.id;
    groups.set(key, [...(groups.get(key) ?? []), link]);
  }
  return [...groups.values()];
}

/** What a gate on the web is found by. It lasts for as long as what it says stays the same. */
export function gateKey(outcome: string, tree: Tree): string {
  let hash = 5381;
  for (let i = 0; i < tree.key.length; i++) hash = ((hash * 33) ^ tree.key.charCodeAt(i)) >>> 0;
  return `g:${outcome}:${hash.toString(36)}`;
}

const COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** What a gate says. Phones have room for the words only on a pick. */
export const gateText = ({ op, size }: Pick<WebGate, "op" | "size">, full: boolean) =>
  !full ? (op === "any" ? "or" : "and") : op === "any" ? `one of ${COUNT[size] ?? size}` : size === 2 ? "both" : `all ${COUNT[size] ?? size}`;

export type WebGate = { key: string; op: "any" | "all"; size: number; cards: string[] };
/** `by` is the gate it comes from, or none for what a result needs outright. */
export type WebLine = { from: string; to: string; by?: "any" | "all"; cards: string[]; missing: boolean };

/** The gates and lines that draw one result. */
export function drawn(outcome: WebOutcome, graph: Pick<WebGraph, "cards">): { gates: WebGate[]; lines: WebLine[] } {
  const gates: WebGate[] = [];
  const lines = new Map<string, WebLine>();
  const has = (card: string) => !graph.cards.get(card)!.missing;
  const walk = (from: string, tree: Tree, by?: "any" | "all") => {
    const cards = leavesOf(tree);
    const to = tree.op ? gateKey(outcome.id, tree) : cardKey(tree.card);
    lines.set(`${from}|${to}`, { from, to, by, cards, missing: !holdsIn(tree, has) });
    if (!tree.op || gates.some((gate) => gate.key === to)) return;
    gates.push({ key: to, op: tree.op, size: tree.parts.length, cards });
    for (const part of tree.parts) walk(to, part, tree.op);
  };
  const { tree, sub } = outcome;
  for (const part of tree.op && !sub ? tree.parts : [tree]) walk(hubKey(outcome.id), part);
  return { gates, lines: [...lines.values()] };
}

export const lineKey = (line: Pick<WebLine, "from" | "to">) => `${line.from}|${line.to}`;

/** A gate holds its own cards in its shaded area, so no line is drawn to them. */
export const isHeld = (line: WebLine) => Boolean(line.by) && line.to.startsWith("c:");

/** Something shaded as one: a result with all it takes, or a gate with what is under it. */
export type WebArea = { key: string; op?: "any" | "all"; lines: WebLine[]; cards: string[]; /** How many areas are around it. */ depth: number };

/** The shaded areas of a result, the outer ones first. */
export function areasOf(outcome: WebOutcome, graph: Pick<WebGraph, "cards">): WebArea[] {
  const { gates, lines } = drawn(outcome, graph);
  const under = (key: string): WebLine[] => lines.filter((line) => line.from === key).flatMap((line) => [line, ...under(line.to)]);
  const areas: WebArea[] = [];
  const walk = (key: string, depth: number) => {
    const gate = gates.find((item) => item.key === key);
    if (areas.some((area) => area.key === key)) return;
    const own = [...new Set(under(key))];
    // A gate with nothing of its own only joins other areas, and its lines show that.
    if (!gate || lines.some((line) => line.from === key && isHeld(line))) areas.push({ key, op: gate?.op, lines: own, cards: gate?.cards ?? outcome.cards, depth });
    for (const line of lines) if (line.from === key && !line.to.startsWith("c:")) walk(line.to, depth + 1);
  };
  walk(hubKey(outcome.id), 0);
  return areas;
}

/** The cards, gates and lines of one of the links in a result, out of all that is drawn for it. */
export function pathOf(outcome: WebOutcome, link: WebLink): Set<string> {
  const path = new Set([hubKey(outcome.id)]);
  for (const way of waysIn(termsOf(link)) ?? [link.cards]) {
    const has = (card: string) => way.includes(card);
    const used = (tree: Tree) => leavesOf(tree).filter(has).length;
    const walk = (from: string, tree: Tree) => {
      const to = tree.op ? gateKey(outcome.id, tree) : cardKey(tree.card);
      path.add(to).add(lineKey({ from, to }));
      if (!tree.op) return;
      let next = tree.parts;
      if (tree.op === "any") {
        // A smaller combo can be inside this one. The branch that takes the most of its cards is its own.
        const open = next.filter((part) => holdsIn(part, has));
        const most = Math.max(...open.map(used));
        next = open.filter((part) => used(part) === most);
      }
      for (const part of next) walk(to, part);
    };
    const { tree, sub } = outcome;
    for (const part of tree.op && !sub ? tree.parts : [tree]) walk(hubKey(outcome.id), part);
  }
  return path;
}

/** A synergy's sides, and guesses, are drawn flat: every card of one helps with every card of the other. */
export const isFlat = (link: WebLink) => link.kind !== "combo" || link.suggested;
export const flatTree = (cards: string[]): Tree => ({ key: `all(${cards.join()})`, op: "all", parts: cards.map((card) => ({ key: card, card })) });

/** Everything the web, the outline and the details read. Pass `inDeck` for the web of one deck. */
export function webGraph(combos: ComboLock[], inDeck?: ReadonlySet<string>, merge = true): WebGraph {
  const cards = new Map<string, WebCard>();
  const links: WebLink[] = [];
  for (const combo of combos) {
    const deck = inDeck && linkInDeck(combo, inDeck);
    const crowded = Boolean(deck) && new Set(combo.columns.flatMap((column) => column.cards.map((card) => card.oracle_id))).size > CROWD;
    const columns = combo.columns
      .filter((column) => column.cards.length > 0)
      .map((column) => {
        const choices = choicesOf(column);
        const held = crowded ? choices.filter((choice) => choice.every((card) => inDeck!.has(card.oracle_id.toLowerCase()))) : [];
        return { ...column, choices: held.length ? held : choices, cards: held.length ? held.flat() : column.cards };
      });
    const slots = columns.map((column) => ({
      id: column.id,
      role: roleOf(column),
      note: column.note ?? "",
      cards: [...new Set(column.cards.map((card) => card.oracle_id.toLowerCase()))],
      choices: column.choices.map((choice) => choice.map((card) => card.oracle_id.toLowerCase())),
    }));
    if (!slots.length) continue;
    const own = [...new Set(slots.flatMap((slot) => slot.cards))];
    for (const card of columns.flatMap((column) => column.cards)) {
      const id = card.oracle_id.toLowerCase();
      if (!cards.has(id)) cards.set(id, { id, card, short: shortName(card.name), lines: [], degree: 0, crowd: false, missing: Boolean(inDeck && !inDeck.has(id)) });
    }
    for (const id of own) cards.get(id)!.degree += 1;
    const name = combo.name.trim() || "Untitled";
    links.push({
      id: combo.id,
      combo,
      name,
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
  for (const card of cards.values()) card.crowd = cards.size > MANY;
  for (const card of cards.values()) same.set(card.short, (same.get(card.short) ?? 0) + 1);
  for (const card of cards.values()) {
    if (same.get(card.short)! > 1) card.short = card.card.name.split(" // ")[0];
    card.lines = wrapName(card.short);
  }
  const outcomes = groupLinks(links, merge).map((group) => outcomeFor(group, isFlat(group[0]) ? flatTree(group[0].cards) : undefined));
  return { links, outcomes, cards };
}

export const linksOf = (graph: WebGraph, card: string) =>
  graph.links
    .filter((link) => link.cards.includes(card))
    .sort((a, b) => Number(a.suggested) - Number(b.suggested) || Number(b.kind === "combo") - Number(a.kind === "combo"));

export const shortOf = (graph: WebGraph, card: string) => graph.cards.get(card)!.short;

/** "Staff, or Mantle and Paruns". */
export const slotText = (graph: WebGraph, slot: WebSlot) => slot.choices.map((cards) => cards.map((card) => shortOf(graph, card)).join(" and ")).join(slot.choices.some((cards) => cards.length > 1) ? ", or " : " or ");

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
