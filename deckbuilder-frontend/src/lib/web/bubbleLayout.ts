import type { Bubble, BubbleNode } from "./bubbles";

/**
 * Where things go inside a bubble. Its webs are small, so they are set in columns like a sentence, and
 * not shaken loose like the whole web: cards joined to each other stand in neighboring columns.
 */
export const CARD_R = 33;
const CELL = { w: 112, h: 110 };
const PAD = 8;
const DOT = 7;
/** Room for what a cluster says over its cards. */
const CAPTION = 20;
/** How far a line between two cards of one column bows out of it. */
const BOW = 24;

/** How tall a card is with a name of this many lines. */
const tall = (lines: number) => 2 * CARD_R + 14 + lines * 15;

export type Placed = { key: string; x: number; y: number; /** Where its cards stand, from its own point. */ cards: { id: string; x: number; y: number }[]; /** The frame of a cluster. */ frame?: { x: number; y: number; w: number; h: number } };
export type Drawn = { w: number; h: number; nodes: Placed[]; dots: { x: number; y: number; tie: number }[]; lines: { d: string; tie: number }[] };

/** `up` and `down` are its reach over and under the point that its lines go to. */
type Item = { key: string; w: number; up: number; down: number; dot: boolean; node?: BubbleNode; tie?: number; cols: number; /** Where each row of a cluster starts. */ rows: number[] };
type Edge = { a: Item; b: Item; tie: number };
type Spot = { x: number; y: number };
type Web = { w: number; h: number; spots: Map<Item, Spot>; edges: Edge[]; down: boolean; cost: number; /** Which column each is in, and from where to where that goes. */ level: Map<Item, number>; bands: [number, number][] };

function itemOf(node: BubbleNode, max: number, linesOf: (card: string) => number): Item {
  const n = node.cards.length;
  if (n === 1) return { key: node.key, w: CELL.w, up: CARD_R + 5, down: CELL.h - CARD_R - 5, dot: false, node, cols: 1, rows: [0] };
  const cols = Math.max(2, Math.min(Math.floor((max - 2 * PAD) / CELL.w), Math.ceil(Math.sqrt(n * 1.5))));
  const rows: number[] = [];
  let h = PAD + CAPTION;
  for (let i = 0; i < n; i += cols) {
    rows.push(h);
    h += tall(Math.max(...node.cards.slice(i, i + cols).map(linesOf))) + 6;
  }
  return { key: node.key, w: Math.min(cols, n) * CELL.w + 2 * PAD, up: h / 2, down: h / 2, dot: false, node, cols, rows };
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
  const bands: [number, number][] = [];
  let along = 0;
  columns.forEach((column, i) => {
    column.forEach((item) => level.set(item, i));
    const thick = down ? Math.max(...column.map((item) => item.up)) + Math.max(...column.map((item) => item.down)) : Math.max(...column.map((item) => item.w));
    const middle = along + (down ? Math.max(...column.map((item) => item.up)) : thick / 2);
    let across = 0;
    const places = column.map((item) => {
      const place = across + (down ? item.w / 2 : item.up);
      // Two dots close together would read as one.
      across += (down ? item.w : item.up + item.down) + gap * (item.dot ? 2.5 : 1);
      return place;
    });
    const centre = (places[0] + places[places.length - 1]) / 2;
    column.forEach((item, j) => spots.set(item, down ? { x: places[j] - centre, y: middle } : { x: middle, y: places[j] - centre }));
    bands.push([along, along + thick]);
    along += thick + (down ? 26 : 34);
  });
  const all = [...spots];
  const x0 = Math.min(...all.map(([item, spot]) => spot.x - item.w / 2));
  const y0 = Math.min(...all.map(([item, spot]) => spot.y - item.up));
  for (const [, spot] of all) {
    spot.x -= x0;
    spot.y -= y0;
  }
  for (const band of bands) for (const i of [0, 1]) band[i] -= down ? y0 : x0;
  const bows = !down && edges.some(({ a, b }) => level.get(a) === level.get(b)) ? BOW : 0;
  const w = Math.max(...all.map(([item, spot]) => spot.x + item.w / 2)) + bows;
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
  return { w, h, spots, edges, down, cost, level, bands };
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

/**
 * Lines turn only in the gap between two columns, and go straight from there to their card. So they
 * pass behind nothing else, however wide or tall the others in the column are.
 */
function lineOf({ a, b }: Edge, { spots, down, level, bands }: Web): string {
  const [first, last] = level.get(a)! <= level.get(b)! ? [a, b] : [b, a];
  const [from, to] = [spots.get(first)!, spots.get(last)!];
  const [i, j] = [level.get(first)!, level.get(last)!];
  const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
  const half = (item: Item) => (item.dot ? 0 : item.node!.cards.length > 1 ? item.w / 2 : CARD_R);
  if (down) {
    if (i === j) {
      if (Math.abs(from.x - to.x) < (first.w + last.w) / 2 + 20) return `M${p(from.x, from.y)}L${p(to.x, to.y)}`;
      const top = bands[i][0];
      return `M${p(from.x, from.y - first.up + 5)}L${p(from.x, top)}C${p(from.x, top - BOW)} ${p(to.x, top - BOW)} ${p(to.x, top)}L${p(to.x, to.y - last.up + 5)}`;
    }
    const [y0, y1] = [bands[i][1], bands[j][0]];
    const mid = (y0 + y1) / 2;
    const end = last.dot ? to.y : to.y - last.up + (last.node!.cards.length > 1 ? 0 : 5);
    return `M${p(from.x, from.y + (first.dot ? 0 : first.down - (first.node!.cards.length > 1 ? 0 : 4)))}L${p(from.x, y0)}C${p(from.x, mid)} ${p(to.x, mid)} ${p(to.x, y1)}L${p(to.x, end)}`;
  }
  if (i === j) {
    const edge = bands[i][1];
    return `M${p(from.x + half(first), from.y)}L${p(edge, from.y)}C${p(edge + BOW, from.y)} ${p(edge + BOW, to.y)} ${p(edge, to.y)}L${p(to.x + half(last), to.y)}`;
  }
  const [x0, x1] = [bands[i][1], bands[j][0]];
  const mid = (x0 + x1) / 2;
  return `M${p(from.x + half(first), from.y)}L${p(x0, from.y)}C${p(mid, from.y)} ${p(mid, to.y)} ${p(x1, to.y)}L${p(to.x - half(last), to.y)}`;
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
export function drawBubble({ nodes, ties }: Pick<Bubble, "nodes" | "ties">, max: number, linesOf: (card: string) => number = () => 2): Drawn {
  const items = new Map(nodes.map((node) => [node.key, itemOf(node, max, linesOf)]));
  const edges: Edge[] = [];
  const dots: Item[] = [];
  ties.forEach((tie, i) => {
    const own = tie.nodes.map((key) => items.get(key)!);
    if (own.length === 2) edges.push({ a: own[0], b: own[1], tie: i });
    else {
      const dot: Item = { key: `dot:${i}`, w: 2 * DOT, up: DOT, down: DOT, dot: true, tie: i, cols: 1, rows: [0] };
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
    for (const band of web.bands) for (const j of [0, 1]) band[j] += web.down ? at[i].y : at[i].x;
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
            return { id, x: ((j % item.cols) - (inRow - 1) / 2) * CELL.w, y: -item.up + item.rows[row] + CARD_R + 3 };
          }),
          frame: one ? undefined : { x: -item.w / 2, y: -item.up, w: item.w, h: item.up + item.down },
        });
      }
    }
    for (const edge of web.edges) out.lines.push({ d: lineOf(edge, web), tie: edge.tie });
  });
  return out;
}
