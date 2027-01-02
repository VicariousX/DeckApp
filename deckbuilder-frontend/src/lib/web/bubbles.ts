import { waysIn } from "./gates";
import { termsOf, type WebGraph, type WebOutcome } from "./graph";

/** One card, or several where any one will do. */
export type BubbleNode = { key: string; cards: string[] };
/** What gives the result together: a line for two, lines that meet in a dot for more. */
export type Tie = { nodes: string[]; links: string[]; missing: boolean };
/** One result with every way to get it. Cards that share no combo stand apart in it. */
export type Bubble = { outcome: WebOutcome; nodes: BubbleNode[]; ties: Tie[]; /** How many sets of cards work. */ ways: number };

/** More ways than this are drawn as the parts of the link, each one cluster. */
const MANY = 2000;
/** This many cards that do the same thing in pairs stand as one cluster. Two are enough where three cards meet. */
const ALIKE = 4;

type Way = { nodes: string[]; links: Set<string> };

const keyOf = (nodes: string[]) => [...nodes].sort().join("|");

/** Ways that say the same once they name clusters are one. */
function merged(ways: Way[]): Way[] {
  const own = new Map<string, Way>();
  for (const way of ways) {
    const nodes = [...new Set(way.nodes)];
    const same = own.get(keyOf(nodes));
    if (same) for (const link of way.links) same.links.add(link);
    else own.set(keyOf(nodes), { nodes, links: new Set(way.links) });
  }
  return [...own.values()];
}

/** Cards that go with exactly the same others, the largest such group. */
function alike(nodes: BubbleNode[], ways: Way[]): BubbleNode[] | null {
  const groups = new Map<string, BubbleNode[]>();
  for (const node of nodes) {
    const own = ways.filter((way) => way.nodes.includes(node.key));
    if (!own.length || own.some((way) => way.nodes.length === 1)) continue;
    const beside = own.map((way) => keyOf(way.nodes.filter((key) => key !== node.key))).sort().join(";");
    const least = own.some((way) => way.nodes.length > 2) ? 2 : ALIKE;
    const id = `${least}:${beside}`;
    groups.set(id, [...(groups.get(id) ?? []), node]);
  }
  const fit = [...groups].filter(([id, group]) => group.length >= Number(id[0])).map(([, group]) => group);
  return fit.sort((a, b) => b.length - a.length)[0] ?? null;
}

export function bubbleOf(outcome: WebOutcome, graph: Pick<WebGraph, "cards">): Bubble {
  let nodes: BubbleNode[] = outcome.cards.map((card) => ({ key: card, cards: [card] }));
  let ways: Way[] = [];
  const large: Way[] = [];
  let count = 0;
  for (const link of outcome.links) {
    const own = waysIn(termsOf(link), MANY);
    if (own) ways.push(...own.map((way) => ({ nodes: way, links: new Set([link.id]) })));
    else {
      const parts = link.slots.map((slot) => ({ key: `${link.id}:${slot.id}`, cards: slot.cards }));
      nodes.push(...parts);
      large.push({ nodes: parts.map((part) => part.key), links: new Set([link.id]) });
      count += link.slots.reduce((n, slot) => n * slot.choices.length, 1);
    }
  }
  ways = merged(ways);
  count += ways.length;
  for (let group = alike(nodes, ways); group; group = alike(nodes, ways)) {
    const cluster = { key: group.map((node) => node.key).join("+"), cards: group.flatMap((node) => node.cards) };
    const keys = new Set(group.map((node) => node.key));
    nodes = [...nodes.filter((node) => !keys.has(node.key)), cluster];
    ways = merged(ways.map((way) => ({ ...way, nodes: way.nodes.map((key) => (keys.has(key) ? cluster.key : key)) })));
  }
  // What a large link holds stands in its clusters, and alone only if another link needs it there.
  const used = new Set([...ways, ...large].flatMap((way) => way.nodes));
  const held = new Set(nodes.filter((node) => used.has(node.key)).flatMap((node) => node.cards));
  nodes = nodes.filter((node) => used.has(node.key) || node.cards.some((card) => !held.has(card)));
  const has = new Map(nodes.map((node) => [node.key, node.cards.some((card) => !graph.cards.get(card)!.missing)]));
  return {
    outcome,
    nodes,
    ties: [...ways, ...large].filter((way) => way.nodes.length > 1).map((way) => ({ nodes: way.nodes, links: [...way.links], missing: way.nodes.some((key) => !has.get(key)) })),
    ways: count,
  };
}

/** Every result in a bubble of its own: combos first, and the ones with the most ways in front. Suggestions come last, in the order they were given. `still` leaves all of them in that order. */
export function bubblesOf(graph: WebGraph, still = false): Bubble[] {
  const rank = ({ outcome }: Bubble) => (outcome.suggested ? 2 : outcome.kind === "combo" ? 0 : 1);
  const bubbles = graph.outcomes.map((outcome) => bubbleOf(outcome, graph));
  return still ? bubbles : bubbles.sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? 0 : b.ways - a.ways || b.nodes.length - a.nodes.length));
}
