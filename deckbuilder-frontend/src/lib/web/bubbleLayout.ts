import type { Bubble, BubbleNode } from "./bubbles";

/**
 * Where things go inside a bubble. Its webs are small, so they are set in columns like a sentence, and
 * not shaken loose like the whole web: cards joined to each other stand in neighboring columns.
 */
export const CARD_R = 33;
const CELL = { w: 112, h: 110 };
const PAD = 8;
const DOT = 7;

export type Placed = { key: string; x: number; y: number; /** Where its cards stand, from its own point. */ cards: { id: string; x: number; y: number }[]; /** The frame of a cluster. */ frame?: { x: number; y: number; w: number; h: number } };
export type Drawn = { w: number; h: number; nodes: Placed[]; dots: { x: number; y: number; tie: number }[]; lines: { d: string; tie: number }[] };

/** `up` and `down` are its reach over and under the point that its lines go to. */
type Item = { key: string; w: number; up: number; down: number; dot: boolean; node?: BubbleNode; tie?: number; cols: number };
type Edge = { a: Item; b: Item; tie: number };
type Spot = { x: number; y: number };
type Web = { w: number; h: number; spots: Map<Item, Spot>; edges: Edge[]; down: boolean; cost: number };

function itemOf(node: BubbleNode, max: number): Item {
  const n = node.cards.length;
  if (n === 1) return { key: node.key, w: CELL.w, up: CARD_R + 5, down: CELL.h - CARD_R - 5, dot: false, node, cols: 1 };
  const cols = Math.max(2, Math.min(Math.floor((max - 2 * PAD) / CELL.w), Math.ceil(Math.sqrt(n * 1.5))));
  const h = Math.ceil(n / cols) * CELL.h + 2 * PAD;
  return { key: node.key, w: Math.min(cols, n) * CELL.w + 2 * PAD, up: h / 2, down: h / 2, dot: false, node, cols };
}

/** Columns outward from some of the items. */
function columnsFrom(roots: Item[], next: Map<Item, Item[]>): Item[][] {
  const seen = new Set(roots);
  const columns = [roots];
  for (let last = roots; last.length; ) {
    const column: Item[] = [];
    for (const item of last) for (const other of next.get(item)!) if (!seen.has(other) && seen.add(other)) column.push(other);
    if (column.length) columns.push(column);
    last = column;
  }
  return columns;
}

/** Puts each column in the order of what its items are joined to, so that lines don't cross. */
function straighten(columns: Item[][], next: Map<Item, Item[]>) {
  const at = new Map<Item, number>();
  const note = (column: Item[]) => column.forEach((item, i) => at.set(item, i - (column.length - 1) / 2));
  columns.forEach(note);
  for (let pass = 0; pass < 6; pass++) {
    const down = pass % 2 === 0;
    for (let i = down ? 1 : columns.length - 2; down ? i < columns.length : i >= 0; i += down ? 1 : -1) {
      const beside = new Set(columns[i + (down ? -1 : 1)]);
      const mean = new Map(columns[i].map((item) => {
        const own = next.get(item)!.filter((other) => beside.has(other));
        return [item, own.length ? own.reduce((sum, other) => sum + at.get(other)!, 0) / own.length : at.get(item)!];
      }));
      columns[i].sort((a, b) => mean.get(a)! - mean.get(b)!);
      note(columns[i]);
    }
  }
}

function arrange(columns: Item[][], edges: Edge[], down: boolean, max: number): Web {
  const spots = new Map<Item, Spot>();
  const level = new Map<Item, number>();
  const gap = 12;
  let along = 0;
  columns.forEach((column, i) => {
    column.forEach((item) => level.set(item, i));
    const thick = down ? Math.max(...column.map((item) => item.up)) + Math.max(...column.map((item) => item.down)) : Math.max(...column.map((item) => item.w));
    const middle = along + (down ? Math.max(...column.map((item) => item.up)) : thick / 2);
    let across = 0;
    const places = column.map((item) => {
      const place = across + (down ? item.w / 2 : item.up);
      across += (down ? item.w : item.up + item.down) + gap;
      return place;
    });
    const centre = (places[0] + places[places.length - 1]) / 2;
    column.forEach((item, j) => spots.set(item, down ? { x: places[j] - centre, y: middle } : { x: middle, y: places[j] - centre }));
    along += thick + (down ? 26 : 34);
  });
  const all = [...spots];
  const x0 = Math.min(...all.map(([item, spot]) => spot.x - item.w / 2));
  const y0 = Math.min(...all.map(([item, spot]) => spot.y - item.up));
  for (const [, spot] of all) {
    spot.x -= x0;
    spot.y -= y0;
  }
  const w = Math.max(...all.map(([item, spot]) => spot.x + item.w / 2));
  const h = Math.max(...all.map(([item, spot]) => spot.y + item.down));

  let crossings = 0;
  let inside = 0;
  const side = (item: Item) => (down ? spots.get(item)!.x : spots.get(item)!.y);
  const sorted = edges.map(({ a, b }) => (level.get(a)! <= level.get(b)! ? [a, b] : [b, a]));
  sorted.forEach(([a, b], i) => {
    if (level.get(a) === level.get(b)) inside += Math.abs(columns[level.get(a)!].indexOf(a) - columns[level.get(a)!].indexOf(b));
    else for (const [c, d] of sorted.slice(i + 1)) if (level.get(a) === level.get(c) && level.get(d)! > level.get(c)! && (side(a) - side(c)) * (side(b) - side(d)) < 0) crossings++;
  });
  const cost = crossings * 3 + inside * 1.5 + Math.max(0, w / max - 1) * 12 + Math.sqrt(w * h) / 150 + Math.abs(Math.log(w / h / 1.6)) * 0.25 + (down ? 0.6 : 0);
  return { w, h, spots, edges, down, cost };
}

/** The best of the ways to set one web in columns. */
function webOf(items: Item[], edges: Edge[], max: number): Web {
  const next = new Map<Item, Item[]>(items.map((item) => [item, []]));
  for (const { a, b } of edges) {
    next.get(a)!.push(b);
    next.get(b)!.push(a);
  }
  // Cards that only hang on the same thing make a good first column together.
  const ends = new Map<Item, Item[]>();
  for (const item of items) if (next.get(item)!.length === 1) ends.set(next.get(item)![0], [...(ends.get(next.get(item)![0]) ?? []), item]);
  const starts = [...items.slice(0, 40).map((item) => [item]), ...[...ends.values()].flatMap((own) => (own.length > 2 ? [own, own.slice(0, Math.ceil(own.length / 2))] : own.length > 1 ? [own] : []))];
  let best: Web | null = null;
  for (const roots of starts) {
    const columns = columnsFrom([...roots], next);
    straighten(columns, next);
    for (const down of [false, true]) {
      const web = arrange(columns, edges, down, max);
      if (!best || web.cost < best.cost) best = web;
    }
  }
  return best!;
}

const n = (value: number) => Math.round(value * 10) / 10;

/** Lines leave sideways, and under each other below the name, so they stay off the names. */
function lineOf({ a, b }: Edge, { spots, down }: Web): string {
  let [from, to] = [spots.get(a)!, spots.get(b)!];
  let [first, last] = [a, b];
  if (down ? from.y > to.y : from.x > to.x) [from, to, first, last] = [to, from, last, first];
  if (down) {
    if (from.y === to.y) return Math.abs(from.x - to.x) < CELL.w * 1.5 ? `M${n(from.x)} ${n(from.y)}L${n(to.x)} ${n(to.y)}` : `M${n(from.x)} ${n(from.y)}Q${n((from.x + to.x) / 2)} ${n(from.y - 90)} ${n(to.x)} ${n(to.y)}`;
    const y0 = from.y + (first.dot ? 0 : first.down - 4);
    const y1 = to.y - (last.dot ? 0 : last.up - 6);
    const mid = (y0 + y1) / 2;
    return `M${n(from.x)} ${n(y0)}C${n(from.x)} ${n(mid)} ${n(to.x)} ${n(mid)} ${n(to.x)} ${n(y1)}`;
  }
  if (from.x === to.x) return `M${n(from.x)} ${n(from.y)}Q${n(from.x + 110)} ${n((from.y + to.y) / 2)} ${n(to.x)} ${n(to.y)}`;
  const x0 = from.x + (first.dot ? 0 : first.node!.cards.length > 1 ? first.w / 2 : CARD_R);
  const x1 = to.x - (last.dot ? 0 : last.node!.cards.length > 1 ? last.w / 2 : CARD_R);
  const mid = (x0 + x1) / 2;
  return `M${n(x0)} ${n(from.y)}C${n(mid)} ${n(from.y)} ${n(mid)} ${n(to.y)} ${n(x1)} ${n(to.y)}`;
}

/** Puts the webs of one bubble in rows. */
function pack(webs: Web[], max: number): { w: number; h: number; at: Spot[] } {
  const [GAP_X, GAP_Y] = [26, 18];
  const widest = Math.max(...webs.map((web) => web.w));
  let best: { w: number; h: number; at: Spot[]; cost: number } | null = null;
  for (let k = 0; k <= 8; k++) {
    const limit = Math.max(widest, Math.min(max, widest + (webs.reduce((sum, web) => sum + web.w + GAP_X, 0) - widest) * (k / 8)));
    const rows: { w: number; h: number; own: number[] }[] = [];
    webs.forEach((web, i) => {
      const row = rows[rows.length - 1];
      if (row && row.w + GAP_X + web.w <= limit) {
        row.w += GAP_X + web.w;
        row.h = Math.max(row.h, web.h);
        row.own.push(i);
      } else rows.push({ w: web.w, h: web.h, own: [i] });
    });
    const w = Math.max(...rows.map((row) => row.w));
    const h = rows.reduce((sum, row) => sum + row.h + GAP_Y, -GAP_Y);
    const cost = Math.sqrt(w * h) / 150 + Math.abs(Math.log(w / h / 1.7));
    if (best && cost >= best.cost) continue;
    const at: Spot[] = [];
    let y = 0;
    for (const row of rows) {
      let x = (w - row.w) / 2;
      for (const i of row.own) {
        at[i] = { x, y: y + (row.h - webs[i].h) / 2 };
        x += webs[i].w + GAP_X;
      }
      y += row.h + GAP_Y;
    }
    best = { w, h, at, cost };
  }
  return best!;
}

/** Draws one bubble in at most this width. */
export function drawBubble({ nodes, ties }: Pick<Bubble, "nodes" | "ties">, max: number): Drawn {
  const items = new Map(nodes.map((node) => [node.key, itemOf(node, max)]));
  const edges: Edge[] = [];
  const dots: Item[] = [];
  ties.forEach((tie, i) => {
    const own = tie.nodes.map((key) => items.get(key)!);
    if (own.length === 2) edges.push({ a: own[0], b: own[1], tie: i });
    else {
      const dot: Item = { key: `dot:${i}`, w: 2 * DOT, up: DOT, down: DOT, dot: true, tie: i, cols: 1 };
      dots.push(dot);
      edges.push(...own.map((item) => ({ a: dot, b: item, tie: i })));
    }
  });
  // Each web is what is joined to each other.
  const home = new Map<Item, Item>();
  const top = (item: Item): Item => (home.has(item) ? top(home.get(item)!) : item);
  for (const { a, b } of edges) if (top(a) !== top(b)) home.set(top(a), top(b));
  const groups = new Map<Item, Item[]>();
  for (const item of [...items.values(), ...dots]) groups.set(top(item), [...(groups.get(top(item)) ?? []), item]);
  const webs = [...groups].sort(([, a], [, b]) => b.length - a.length).map(([key, own]) => webOf(own, edges.filter((edge) => top(edge.a) === key), max));
  if (!webs.length) return { w: 0, h: 0, nodes: [], dots: [], lines: [] };

  const { w, h, at } = pack(webs, max);
  const out: Drawn = { w, h, nodes: [], dots: [], lines: [] };
  webs.forEach((web, i) => {
    for (const spot of web.spots.values()) {
      spot.x += at[i].x;
      spot.y += at[i].y;
    }
    for (const [item, { x, y }] of web.spots) {
      if (item.dot) out.dots.push({ x, y, tie: item.tie! });
      else {
        const { cards } = item.node!;
        const one = cards.length === 1;
        const rows = Math.ceil(cards.length / item.cols);
        out.nodes.push({
          key: item.key, x, y,
          cards: cards.map((id, j) => {
            if (one) return { id, x: 0, y: 0 };
            const row = Math.floor(j / item.cols);
            const inRow = row === rows - 1 ? cards.length - row * item.cols : item.cols;
            return { id, x: ((j % item.cols) - (inRow - 1) / 2) * CELL.w, y: -item.up + PAD + row * CELL.h + CARD_R + 5 };
          }),
          frame: one ? undefined : { x: -item.w / 2, y: -item.up, w: item.w, h: item.up + item.down },
        });
      }
    }
    for (const edge of web.edges) out.lines.push({ d: lineOf(edge, web), tie: edge.tie });
  });
  return out;
}
