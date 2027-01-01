import { leavesOf, withCard, type Tree } from "./gates";
import {
  cardKey, drawn, flatTree, gateKey, gateText, groupLinks, hubKey, isFlat, linksOf, needs, outcomeFor,
  type WebCard, type WebGraph, type WebOutcome,
} from "./graph";
import { nudge, type LayoutInput, type LayoutNode, type Spots } from "./layout";

/** What is picked on the web: a link, with maybe one of its cards open, a card, or a result that several combos give, with maybe one of them traced. */
export type WebFocus = { link: string; card?: string; result?: undefined; trace?: undefined } | { card: string; link?: undefined; result?: undefined; trace?: undefined } | { result: string; trace?: string; card?: undefined; link?: undefined } | null;

export const radiusOf = (card: WebCard) => (card.crowd ? 24 : 36) + Math.min(card.degree, 6) * 4;
/** Words are drawn larger on phones, where the whole web is shown smaller. */
export const wordScale = (phone: boolean) => (phone ? 1.55 : 1.08);
export const LINE_HEIGHT = 15;

export const labelWidth = (outcome: WebOutcome) => outcome.label.length * 7.7 + 24;

export const GATE_HEIGHT = 22;
export const gateWidth = (text: string) => Math.max(38, text.length * 7.2 + 18);

/** Phones name only the cards that join links, until one is picked. */
export const namedInOverview = (card: WebCard, phone: boolean) => !phone || card.degree > 1;

function cardBox(card: WebCard, phone: boolean, focused: boolean): LayoutNode {
  const r = radiusOf(card);
  const named = focused || namedInOverview(card, phone);
  const words = named ? (card.lines.length * LINE_HEIGHT + 7 + (focused ? 15 : 0)) * wordScale(phone) : 0;
  const longest = Math.max(...card.lines.map((line) => line.length));
  return {
    id: cardKey(card.id),
    hub: false,
    w: Math.max(2 * r, named ? longest * 7.4 * wordScale(phone) : 0) + (card.crowd ? 12 : 24),
    h: 2 * r + words + (card.crowd ? 8 : 20),
    drop: words / 2,
  };
}

function hubBox(outcome: WebOutcome, phone: boolean): LayoutNode {
  const id = hubKey(outcome.id);
  if (outcome.kind !== "combo" && !outcome.suggested) return { id, hub: true, w: 24, h: 24, drop: 0 };
  return { id, hub: true, w: labelWidth(outcome) * wordScale(phone) + 10, h: 28 * wordScale(phone) + 10, drop: 0 };
}

export function boxesOf(graph: WebGraph, phone: boolean, outcomes?: WebOutcome[]): LayoutNode[] {
  const scale = wordScale(phone);
  return [
    ...[...graph.cards.values()].map((card) => cardBox(card, phone, Boolean(outcomes))),
    ...(outcomes ?? graph.outcomes).flatMap((outcome) => [
      hubBox(outcome, phone),
      ...drawn(outcome, graph).gates.map((gate) => ({ id: gate.key, hub: true, w: gateWidth(gateText(gate, !phone || Boolean(outcomes))) * scale + 6, h: GATE_HEIGHT * scale + 6, drop: 0 })),
    ]),
  ];
}

/** Cards around a link stand in rings, so a link with many of them has room for each. */
const FIRST_RING = 10;
const NEXT_RING = 125;

function ringOut(at: number): number {
  let ring = 0;
  for (let left = at, holds = FIRST_RING; left >= holds; ring++) {
    left -= holds;
    holds += 6;
  }
  return ring && ring * NEXT_RING + 30;
}

export function layoutInput(graph: WebGraph, stage: { w: number; h: number }, phone: boolean): LayoutInput {
  return {
    nodes: boxesOf(graph, phone),
    lines: graph.outcomes.flatMap((outcome) =>
      drawn(outcome, graph).lines.map(({ from, to, cards }, i) => ({
        hub: from,
        card: to,
        length:
          to === cardKey(cards[0])
            ? radiusOf(graph.cards.get(cards[0])!) + (from !== hubKey(outcome.id) ? 34 : outcome.kind === "combo" || outcome.suggested ? 74 : 52) + ringOut(i)
            : phone ? 66 : 80,
      }))
    ),
    stage,
    tall: phone,
  };
}

/** Where everything of a pick stands, and the results to draw for it. */
export type Ring = { spots: Spots; outcomes: WebOutcome[] };

/**
 * A picked card or link gets its own tidy ring, however big the web is. A result that several combos
 * give already stands together, so it keeps its shape from the web and nobody has to read it anew.
 * Phones have only a low strip over the details, where a ring fits better.
 */
export function ringOf(graph: WebGraph, focus: WebFocus, phone: boolean, web?: Spots): Ring | null {
  if (!focus) return null;
  const whole = web && !phone && focus.result ? graph.outcomes.find((outcome) => outcome.id === focus.result) : undefined;
  if (whole) {
    const keys = [hubKey(whole.id), ...drawn(whole, graph).gates.map((gate) => gate.key), ...whole.cards.map(cardKey)];
    if (keys.every((key) => web![key])) return { spots: Object.fromEntries(keys.map((key) => [key, web![key]])), outcomes: [whole] };
  }
  const sx = phone ? 1.2 : 1.22;
  const sy = phone && !focus.card ? 1.12 : 0.92;
  const spots: Spots = {};
  const seen = new Set<string>();
  /** One side of the ring: a branch of the result in the middle, or a result with what it takes beside the card. */
  let sides: { tree: Tree; hub?: WebOutcome }[];
  let middle: WebOutcome | undefined;
  const own = focus.card && !focus.link ? linksOf(graph, focus.card) : [];
  if (focus.result) middle = graph.outcomes.find((outcome) => outcome.id === focus.result);
  else if (focus.link || own.length === 1) {
    const link = focus.link ? graph.links.find((item) => item.id === focus.link) : own[0];
    // As the person made it. Pairs that don't go together are marked on the cards.
    if (link) middle = outcomeFor([link], needs([{ ...link, works: () => true }]));
  }
  let outcomes: WebOutcome[];
  if (middle) {
    spots[middle.sub ? gateKey(middle.id, middle.tree) : hubKey(middle.id)] = { x: 0, y: 0 };
    outcomes = [middle];
    sides = (middle.tree.op ? middle.tree.parts : [middle.tree]).map((tree) => ({ tree }));
  } else {
    if (!focus.card || !own.length) return null;
    const card = focus.card;
    spots[cardKey(card)] = { x: 0, y: 0 };
    seen.add(card);
    const merged = graph.outcomes.some((outcome) => outcome.links.length > 1);
    sides = groupLinks(own, merged).map((links) => {
      const tree = isFlat(links[0]) ? flatTree(links[0].slots.filter((slot) => !slot.cards.includes(card)).flatMap((slot) => slot.cards)) : needs(links, card);
      return { tree, hub: outcomeFor(links, withCard(card, tree)) };
    });
    outcomes = sides.map((side) => side.hub!);
  }

  const rings = sides.map(({ tree, hub }) => ({ tree, hub, cards: leavesOf(tree).filter((id) => !seen.has(id) && seen.add(id)) }));
  const weights = rings.map(({ tree, hub, cards }) => Math.max(1.35, cards.length + (tree.op && !hub ? 0.7 : 0.35)));
  const all = weights.reduce((a, b) => a + b, 0);
  const levels = Math.max(...rings.map(({ tree, hub }) => gatesDeep(tree) - (hub && tree.op === "all" ? 1 : 0)));
  const least = (middle ? (phone ? 200 : 225) : phone ? 210 : 280) * (1 + 0.24 * Math.max(0, levels - (middle ? 1 : 0)));
  // Many cards stand three deep, or the ring gets too wide to read.
  const deep = all > 20;
  const R = Math.max(least, (all * (phone ? 88 : 130)) / (Math.PI * (deep ? 3.4 : 2)));
  // One result beside a card fans out over it, and doesn't come round to its other side.
  // Over a gate in the middle there is a gap for the label it belongs to.
  const gap = !middle?.sub ? 0 : phone ? 0.55 : 0.34;
  const round = Math.PI * (middle || rings.length > 1 ? 2 - gap : 0.9);
  let from = gap ? (-Math.PI * (1 - gap)) / 2 : -Math.PI / 2 - ((weights[0] / all) * round) / 2;
  if (middle?.sub) spots[hubKey(middle.id)] = { x: 0, y: -R * 0.62 * sy };
  let before = 0;
  rings.forEach(({ tree, hub, cards }, i) => {
    const span = (weights[i] / all) * round;
    const centre = from + span / 2;
    const at = (angle: number, reach: number) => ({ x: Math.cos(angle) * reach * sx, y: Math.sin(angle) * reach * sy });
    const angles = new Map(cards.map((id, j) => [id, cards.length === 1 ? centre : from + (span * (j + 0.5)) / cards.length]));
    const loose = !tree.op || Boolean(hub && tree.op === "all" && tree.parts.every((part) => !part.op));
    cards.forEach((id, j) => {
      spots[cardKey(id)] = at(angles.get(id)!, R * (deep ? 1 + ((before + j) % 3) * 0.36 : loose && cards.length > 1 && j % 2 ? 1.13 : 1));
    });
    // Gates stand between what they belong to and their cards, on the way to the middle of those.
    const start = hub ? 0.5 : 0;
    const walk = (branch: Tree, depth: number) => {
      if (!branch.op) return;
      const mine = leavesOf(branch).flatMap((id) => angles.get(id) ?? []);
      const angle = mine.length ? mine.reduce((a, b) => a + b, 0) / mine.length : centre;
      spots[gateKey((hub ?? middle!).id, branch)] ??= at(angle, R * (start + (1 - start) * Math.max(0.2, 1 - 0.3 * gatesDeep(branch))));
      for (const part of branch.parts) walk(part, depth + 1);
    };
    if (hub) {
      spots[hubKey(hub.id)] = at(centre, R * start);
      for (const part of tree.op === "all" ? tree.parts : [tree]) walk(part, 1);
    } else walk(tree, 1);
    from += span;
    before += cards.length;
  });
  // The ring is tidy by itself. Gates are in between, where names and other gates can be.
  const gates = new Set(outcomes.flatMap((outcome) => drawn(outcome, graph).gates.map((gate) => gate.key)).filter((key) => !middle?.sub || key !== gateKey(middle.id, middle.tree)));
  const nodes = boxesOf(graph, phone, outcomes).filter((node) => spots[node.id]);
  if (gates.size < 2 || nodes.length > 40) return { spots, outcomes };
  const lines = outcomes.flatMap((outcome) =>
    drawn(outcome, graph).lines.map(({ from, to }) => ({ hub: from, card: to, length: Math.hypot(spots[from].x - spots[to].x, spots[from].y - spots[to].y) }))
  );
  return { spots: nudge({ nodes, lines, stage: { w: 0, h: 0 }, tall: phone }, spots, gates), outcomes };
}

const gatesDeep = (tree: Tree): number => (tree.op ? 1 + Math.max(0, ...tree.parts.map(gatesDeep)) : 0);
