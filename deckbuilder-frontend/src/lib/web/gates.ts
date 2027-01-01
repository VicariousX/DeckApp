import type { Works } from "../ways";

/**
 * Cards joined by "and" and "or". "Krenko and (Staff or (Mantle and Paruns))" is an `all` with a card
 * and an `any` in it. The `key` is the same for the same meaning, in whatever order it was written.
 */
export type Tree = { key: string; card: string; op?: undefined } | Gate;
export type Gate = { key: string; op: "any" | "all"; parts: Tree[] };

/** One part of a link as the web holds it: any one of these choices, with every card in it. */
export type Choices = string[][];

/** More ways than this are not written out one by one. */
const ENOUGH = 80;

const leaf = (card: string): Tree => ({ key: card, card });

function gate(op: Gate["op"], parts: Tree[]): Tree {
  const flat = new Map(parts.flatMap((part) => (part.op === op ? part.parts : [part])).map((part) => [part.key, part]));
  const own = [...flat.values()];
  return own.length === 1 ? own[0] : { key: `${op}(${[...flat.keys()].sort().join()})`, op, parts: own };
}

const partsIn = (tree: Tree, op: Gate["op"]) => (tree.op === op ? tree.parts : [tree]);
const treeOf = (choices: Choices) => gate("any", choices.map((cards) => gate("all", cards.map(leaf))));

/** The card, and everything this takes. */
export const withCard = (card: string, tree: Tree): Tree => gate("all", [leaf(card), tree]);

/** Every card in it, once each, in reading order. */
export const leavesOf = (tree: Tree): string[] => [...new Set(tree.op ? tree.parts.flatMap(leavesOf) : [tree.card])];

/** How many lines it takes to draw. */
const linesIn = (tree: Tree): number => (tree.op ? tree.parts.reduce((n, part) => n + 1 + linesIn(part), 0) : 0);

/** Whether these cards are enough. */
export const holdsIn = (tree: Tree, has: (card: string) => boolean): boolean =>
  !tree.op ? has(tree.card) : tree.op === "all" ? tree.parts.every((part) => holdsIn(part, has)) : tree.parts.some((part) => holdsIn(part, has));

/**
 * Writes "these, or those, or those" with as little repeated as it can: what several have in common is
 * said once, in front of what they differ in. It says exactly the same, so no combo is lost or made up.
 */
export function factor(terms: Tree[][]): Tree {
  const own = [...new Map(terms.map((term) => [gate("all", term).key, [...new Map(term.map((part) => [part.key, part])).values()]])).values()];
  const plain = () => gate("any", own.map((term) => gate("all", term)));
  if (own.length < 2) return plain();

  const counts = new Map<string, { part: Tree; n: number }>();
  for (const term of own) for (const part of term) counts.set(part.key, { part, n: (counts.get(part.key)?.n ?? 0) + 1 });
  // A combo that is only the shared part would have nothing left to show, so it isn't shared then.
  const alone = new Set(own.filter((term) => term.length === 1).map(([part]) => part.key));
  let best: { part: Tree; n: number } | undefined;
  for (const item of counts.values()) if (item.n > 1 && !alone.has(item.part.key) && item.n > (best?.n ?? 1)) best = item;
  if (!best) return plain();

  const { key } = best.part;
  const has = (term: Tree[]) => term.some((part) => part.key === key);
  const rest = own.filter((term) => !has(term));
  const shared = [best.part, ...partsIn(factor(own.filter(has).map((term) => term.filter((part) => part.key !== key))), "all")];
  if (!rest.length) return gate("all", shared);
  // What is left can have the same shape, such as A and (C or D), beside B and (C or D).
  return factor([shared, ...partsIn(factor(rest), "any").map((term) => partsIn(term, "all"))]);
}

export type Terms = { parts: Choices[]; works: Works; /** Some of its pairs don't go together. */ picky: boolean };

/** Every set of cards that is enough, or null when there are too many to write out. */
export function waysIn({ parts, works }: Terms, most = ENOUGH): string[][] | null {
  let ways: string[][] = [[]];
  for (const choices of parts) {
    ways = ways.flatMap((way) => choices.filter((cards) => cards.every((card) => way.every((other) => works(other, card)))).map((cards) => [...way, ...cards]));
    if (ways.length > most) return null;
  }
  return ways;
}

/**
 * What it takes for any one of these links, in the fewest lines. With `card`, what it takes beside
 * that card, for links it is in.
 */
export function needsOf(links: Terms[], card?: string): Tree {
  const own = (choices: Choices) => choices.some((cards) => cards.includes(card!));
  const beside = (choices: Choices): Choices => choices.filter((cards) => cards.includes(card!)).map((cards) => cards.filter((id) => id !== card)).filter((cards) => cards.length);
  const asDrawn = links.map(({ parts }) => (card === undefined ? parts : parts.flatMap((choices) => (own(choices) ? [beside(choices)].filter((left) => left.length) : [choices]))).map(treeOf));
  if (links.length === 1 && !links[0].picky) return gate("all", asDrawn[0]);

  const ways = links.map((link) => waysIn(link));
  const all = ways.every((list) => list !== null) ? ways.flat() as string[][] : null;
  const use = all && (card === undefined ? all : all.filter((way) => way.includes(card)).map((way) => way.filter((id) => id !== card)));
  const written = use && use.length > 0 && use.length <= ENOUGH ? factor(use.map((way) => way.map(leaf))) : null;
  if (written && links.some((link) => link.picky)) return written;
  const short = factor(asDrawn);
  return written && linesIn(written) < linesIn(short) ? written : short;
}
