import { cardKey, type WebCard } from "./graph";
import { BEND, type LayoutNode, type Spot, type Spots } from "./layout";
import { LINE_HEIGHT, radiusOf } from "./view";

/** Where a card's name stands. Under the card, unless a line runs through it there. */
export type Side = "below" | "above" | "left" | "right";

type Box = { x0: number; x1: number; y0: number; y1: number };

const SIDES: [Side, number][] = [["below", 0], ["above", 1], ["right", 2], ["left", 2]];
/** Names keep this clear of their card. */
const GAP = 4;
const THROUGH = 10;
const OVER = 14;

/** The room a name takes, from the middle of its card. */
export function nameBox(card: WebCard, side: Side, words: number, role = ""): Box {
  const r = radiusOf(card) + GAP;
  const w = Math.max(...card.lines.map((line) => line.length * 7.4), role.length * 6.9) * words;
  const h = (card.lines.length + (role ? 1 : 0)) * LINE_HEIGHT * words;
  if (side === "below") return { x0: -w / 2, x1: w / 2, y0: r, y1: r + h };
  if (side === "above") return { x0: -w / 2, x1: w / 2, y0: -r - h, y1: -r };
  return side === "right" ? { x0: r, x1: r + w, y0: -h / 2, y1: h / 2 } : { x0: -r - w, x1: -r, y0: -h / 2, y1: h / 2 };
}

const shifted = (box: Box, by: Spot): Box => ({ x0: box.x0 + by.x, x1: box.x1 + by.x, y0: box.y0 + by.y, y1: box.y1 + by.y });
const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const STEPS = 24;
/** Points along a line as it is drawn. */
function along(a: Spot, b: Spot): Spot[] {
  const mx = (a.x + b.x) / 2 + (b.y - a.y) * BEND;
  const my = (a.y + b.y) / 2 - (b.x - a.x) * BEND;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
  });
}

type Input = {
  /** The cards whose names show. */
  cards: WebCard[];
  /** Everything that is drawn, by its box. */
  nodes: LayoutNode[];
  lines: { from: string; to: string }[];
  spots: Spots;
  words: number;
  roles?: ReadonlyMap<string, string>;
  /** Cards with a button at their top right corner. */
  marked?: (card: string) => boolean;
};

/** Gives each name the side of its card with the fewest lines through it and nothing under it. */
export function nameSides({ cards, nodes, lines, spots, words, roles, marked }: Input): Map<string, Side> {
  const sides = new Map<string, Side>();
  const named = cards.filter((card) => spots[cardKey(card.id)]);
  const paths = lines.flatMap(({ from, to }) => {
    if (!spots[from] || !spots[to]) return [];
    const points = along(spots[from], spots[to]);
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    return [{ points, box: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }];
  });
  const names = new Map(named.map((card) => [card.id, shifted(nameBox(card, "below", words, roles?.get(card.id)), spots[cardKey(card.id)])]));
  const solid = nodes.filter((node) => spots[node.id]).map((node) => {
    // A card's box holds its name too, which is looked at by itself.
    const w = node.hub ? node.w : node.h - 2 * node.drop - 8;
    const h = node.hub ? node.h : w;
    return { id: node.id, box: shifted({ x0: -w / 2, x1: w / 2, y0: -h / 2, y1: h / 2 }, spots[node.id]) };
  });
  const cost = (card: WebCard, box: Box) => {
    let sum = 0;
    for (const path of paths) if (meet(path.box, box) && path.points.some((p) => p.x > box.x0 && p.x < box.x1 && p.y > box.y0 && p.y < box.y1)) sum += THROUGH;
    for (const other of solid) if (other.id !== cardKey(card.id) && meet(other.box, box)) sum += OVER;
    for (const [id, other] of names) if (id !== card.id && meet(other, box)) sum += OVER;
    return sum;
  };
  // Twice, as a name that moves can make room for one before it.
  for (let pass = 0; pass < 2; pass++) {
    for (const card of named) {
      let best = Infinity;
      for (const [side, extra] of SIDES) {
        const box = shifted(nameBox(card, side, words, roles?.get(card.id)), spots[cardKey(card.id)]);
        const now = extra + cost(card, box) + (marked?.(card.id) && (side === "above" || side === "right") ? OVER : 0);
        if (now >= best) continue;
        best = now;
        sides.set(card.id, side);
        names.set(card.id, box);
      }
    }
  }
  return sides;
}
