/**
 * Where everything on the web goes. Plain numbers in and out, so it can run in a worker.
 *
 * A layout is scored by what makes it hard to read: lines that cross, lines that run through a card
 * or its name, things that overlap, long lines. Cards are then moved about, and moves that lower the
 * score are kept.
 */
export type Spot = { x: number; y: number };
export type Spots = Record<string, Spot>;

/** A card (not a `hub`), a link's label, or a gate between the two. `drop` is how far the middle of its box sits under its point. */
export type LayoutNode = { id: string; hub: boolean; w: number; h: number; drop: number };
/** From a label or a gate to a card or a gate below it. */
export type LayoutLine = { hub: string; card: string; length: number };
export type LayoutInput = {
  nodes: LayoutNode[];
  lines: LayoutLine[];
  stage: { w: number; h: number };
  /** Phones: the web grows down instead of sideways. */
  tall: boolean;
};

/** How far a line bows out, as a share of its length. The web draws its lines with the same number. */
export const BEND = 0.06;

type Point = [number, number];
type Path = { p: [Point, Point, Point]; x0: number; x1: number; y0: number; y1: number };
type Edge = { i: number; hub: Node; card: Node; want: number };
type Node = LayoutNode & Spot & { edges: Edge[]; pack: Node[] };
type Model = { nodes: Node[]; edges: Edge[]; paths: Path[]; tall: boolean; room: number };

const CROSSING = 70;
const THROUGH = 48;
const TAU = Math.PI * 2;

function randomFrom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

function crosses(a: Point, b: Point, c: Point, d: Point) {
  return (
    side(a[0], a[1], b[0], b[1], c[0], c[1]) * side(a[0], a[1], b[0], b[1], d[0], d[1]) < 0 &&
    side(c[0], c[1], d[0], d[1], a[0], a[1]) * side(c[0], c[1], d[0], d[1], b[0], b[1]) < 0
  );
}

/** A line as two straight pieces through its bend, near enough to the curve that is drawn. */
function pathOf({ hub: a, card: b }: Edge): Path {
  const mx = (a.x + b.x) / 2 + ((b.y - a.y) * BEND) / 2;
  const my = (a.y + b.y) / 2 - ((b.x - a.x) * BEND) / 2;
  return {
    p: [[a.x, a.y], [mx, my], [b.x, b.y]],
    x0: Math.min(a.x, b.x, mx),
    x1: Math.max(a.x, b.x, mx),
    y0: Math.min(a.y, b.y, my),
    y1: Math.max(a.y, b.y, my),
  };
}

function meet(a: Path, b: Path) {
  if (a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0) return false;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if (crosses(a.p[i], a.p[i + 1], b.p[j], b.p[j + 1])) return true;
  return false;
}

function runsThrough(path: Path, node: Node, pad: number) {
  const x0 = node.x - node.w / 2 - pad;
  const x1 = node.x + node.w / 2 + pad;
  const y0 = node.y + node.drop - node.h / 2 - pad;
  const y1 = node.y + node.drop + node.h / 2 + pad;
  if (path.x1 < x0 || path.x0 > x1 || path.y1 < y0 || path.y0 > y1) return false;
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = path.p[i];
    const [bx, by] = path.p[i + 1];
    let from = 0;
    let to = 1;
    let inside = true;
    for (const [d, s, lo, hi] of [[bx - ax, ax, x0, x1], [by - ay, ay, y0, y1]]) {
      if (Math.abs(d) < 1e-6) {
        if (s < lo || s > hi) inside = false;
        continue;
      }
      const u = (lo - s) / d;
      const w = (hi - s) / d;
      from = Math.max(from, Math.min(u, w));
      to = Math.min(to, Math.max(u, w));
    }
    if (inside && from < to) return true;
  }
  return false;
}

function modelOf(input: LayoutInput, spots: Spots): Model {
  const nodes: Node[] = input.nodes.map((node) => ({ ...node, x: spots[node.id]?.x ?? 0, y: spots[node.id]?.y ?? 0, edges: [], pack: [] }));
  const at = new Map(nodes.map((node) => [node.id, node]));
  const edges: Edge[] = [];
  for (const line of input.lines) {
    const hub = at.get(line.hub);
    const card = at.get(line.card);
    if (!hub || !card) continue;
    const edge = { i: edges.length, hub, card, want: line.length };
    edges.push(edge);
    hub.edges.push(edge);
    card.edges.push(edge);
  }
  // A link moves together with the cards that only it uses.
  const below = (node: Node): Node[] => [node, ...node.edges.filter((edge) => edge.hub === node).flatMap(({ card }) => (card.hub ? below(card) : card.edges.length === 1 ? [card] : []))];
  for (const node of nodes) node.pack = node.hub ? below(node) : [node];
  return { nodes, edges, paths: edges.map(pathOf), tall: input.tall, room: Math.max(1, Math.sqrt(nodes.length / 40)) };
}

/** Where two lines meet by rights. */
const shared = (a: Edge, b: Edge) => (a.hub === b.hub || a.hub === b.card ? a.hub : a.card === b.card || a.card === b.hub ? a.card : undefined);

function costOf(model: Model, node: Node): number {
  let cost = 0;
  for (const edge of node.edges) {
    const path = model.paths[edge.i];
    const { hub, card, want } = edge;
    const length = Math.hypot(hub.x - card.x, hub.y - card.y);
    cost += (Math.max(0, length - want) / 46) ** 2 * 2 + (Math.max(0, want - length) / 22) ** 2 * 4;
    for (const other of model.edges) {
      if (other === edge) continue;
      const o = shared(edge, other);
      if (o) {
        // Two lines leaving the same place at nearly the same angle read as one.
        const s = o === hub ? card : hub;
        const t = o === other.hub ? other.card : other.hub;
        const gap = Math.abs(Math.atan2(side(o.x, o.y, s.x, s.y, t.x, t.y), (s.x - o.x) * (t.x - o.x) + (s.y - o.y) * (t.y - o.y)));
        if (gap < 0.42) cost += (0.42 - gap) * 40;
      } else if (meet(path, model.paths[other.i])) cost += CROSSING;
    }
    for (const other of model.nodes) if (other !== hub && other !== card && runsThrough(path, other, 5)) cost += THROUGH;
  }
  for (const other of model.nodes) {
    if (other === node) continue;
    const ox = (other.w + node.w) / 2 + 12 - Math.abs(other.x - node.x);
    const oy = (other.h + node.h) / 2 + 10 - Math.abs(other.y + other.drop - node.y - node.drop);
    if (ox > 0 && oy > 0) cost += 40 + Math.min(ox, oy) * 3;
  }
  for (const edge of model.edges) if (edge.hub !== node && edge.card !== node && runsThrough(model.paths[edge.i], node, 5)) cost += THROUGH;
  // Stay near the middle, in the shape of the screen.
  const x = node.x / model.room;
  const y = node.y / model.room;
  return cost + (model.tall ? (x / 150) ** 2 * 3 + (y / 420) ** 2 * 2 : (x / 560) ** 2 * 2 + (y / 215) ** 2 * 3);
}

function totalCost(model: Model) {
  model.paths = model.edges.map(pathOf);
  return model.nodes.reduce((sum, node) => sum + costOf(model, node), 0);
}

function anneal(model: Model, free: Node[], rounds: number, startHeat: number, random: () => number, packs: boolean) {
  if (!free.length) return;
  model.paths = model.edges.map(pathOf);
  for (let round = 0; round < rounds; round++) {
    const heat = startHeat * (1 - round / rounds);
    const node = free[Math.floor(random() * free.length)];
    const pack = !packs || random() < 0.35 ? [node] : node.pack;
    const before = pack.map(({ x, y }) => [x, y]);
    let was = 0;
    for (const item of pack) was += costOf(model, item);

    if (random() < 0.25 && node.edges.length) {
      // Swing round to another side of something it is joined to.
      const edge = node.edges[Math.floor(random() * node.edges.length)];
      const other = edge.hub === node ? edge.card : edge.hub;
      const angle = random() * TAU;
      const reach = edge.want * (1 + random() * 0.35);
      const dx = other.x + Math.cos(angle) * reach - node.x;
      const dy = other.y + Math.sin(angle) * reach - node.y;
      for (const item of pack) {
        item.x += dx;
        item.y += dy;
      }
    } else if (random() < 0.2 && pack.length > 1) {
      const turn = (random() - 0.5) * 3;
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      for (const item of pack) {
        const x = item.x - node.x;
        const y = item.y - node.y;
        item.x = node.x + x * c - y * s;
        item.y = node.y + x * s + y * c;
      }
    } else {
      const step = 8 + 150 * heat * heat;
      const dx = (random() + random() - 1) * step;
      const dy = (random() + random() - 1) * step;
      for (const item of pack) {
        item.x += dx;
        item.y += dy;
      }
    }

    const touched = new Set(pack.flatMap((item) => item.edges));
    const oldPaths = [...touched].map((edge) => [edge.i, model.paths[edge.i]] as const);
    for (const edge of touched) model.paths[edge.i] = pathOf(edge);
    let now = 0;
    for (const item of pack) now += costOf(model, item);
    if (now - was > heat * heat * 9 * -Math.log(random() + 1e-9)) {
      pack.forEach((item, i) => ([item.x, item.y] = before[i]));
      for (const [i, path] of oldPaths) model.paths[i] = path;
    }
  }
}

/** Pulls joined things together and pushes the rest apart. A far better start than chance once there are many. */
function relax(model: Model, rounds: number) {
  const { nodes, edges, tall, room } = model;
  for (let round = 0; round < rounds; round++) {
    const heat = 1 - round / rounds;
    const pushes = nodes.map(() => [0, 0]);
    const at = new Map(nodes.map((node, i) => [node, i]));
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x || 0.1;
        const dy = nodes[i].y - nodes[j].y || 0.1;
        const push = 16000 / (dx * dx + dy * dy + 100);
        const d = Math.hypot(dx, dy);
        pushes[i][0] += (dx / d) * push;
        pushes[i][1] += (dy / d) * push;
        pushes[j][0] -= (dx / d) * push;
        pushes[j][1] -= (dy / d) * push;
      }
    }
    for (const { hub, card, want } of edges) {
      const dx = card.x - hub.x;
      const dy = card.y - hub.y;
      const d = Math.hypot(dx, dy) || 1;
      const pull = (d - want) * 0.12;
      const h = pushes[at.get(hub)!];
      const c = pushes[at.get(card)!];
      h[0] += (dx / d) * pull;
      h[1] += (dy / d) * pull;
      c[0] -= (dx / d) * pull;
      c[1] -= (dy / d) * pull;
    }
    nodes.forEach((node, i) => {
      const [x, y] = pushes[i];
      const step = Math.min(1, (10 + 120 * heat) / (Math.hypot(x, y) || 1));
      node.x += x * step - (node.x * (tall ? 0.02 : 0.004)) / room;
      node.y += y * step - (node.y * (tall ? 0.006 : 0.02)) / room;
    });
  }
}

export type Tangles = { crossings: number; through: number; overlaps: number };

/** What is still in the way of reading it. */
export function tanglesIn(input: LayoutInput, spots: Spots): Tangles {
  return countTangles(modelOf(input, spots));
}

function countTangles(model: Model): Tangles {
  const paths = model.edges.map(pathOf);
  const found = { crossings: 0, through: 0, overlaps: 0 };
  model.edges.forEach((edge, i) => {
    for (const other of model.edges.slice(i + 1)) {
      if (!shared(edge, other) && meet(paths[i], paths[other.i])) found.crossings++;
    }
    for (const node of model.nodes) if (node !== edge.hub && node !== edge.card && runsThrough(paths[i], node, 0)) found.through++;
  });
  model.nodes.forEach((a, i) => {
    for (const b of model.nodes.slice(i + 1)) {
      if ((a.w + b.w) / 2 > Math.abs(a.x - b.x) && (a.h + b.h) / 2 > Math.abs(a.y + a.drop - b.y - b.drop)) found.overlaps++;
    }
  });
  return found;
}

/** Cards and links that are joined to each other, however far along. */
function groupsOf(input: LayoutInput): LayoutInput[] {
  const next = new Map<string, string[]>(input.nodes.map((node) => [node.id, []]));
  for (const { hub, card } of input.lines) {
    next.get(hub)?.push(card);
    next.get(card)?.push(hub);
  }
  const seen = new Set<string>();
  const groups: LayoutInput[] = [];
  for (const { id } of input.nodes) {
    if (seen.has(id)) continue;
    seen.add(id);
    const group = [id];
    for (const at of group) {
      for (const other of next.get(at) ?? []) {
        if (seen.has(other)) continue;
        seen.add(other);
        group.push(other);
      }
    }
    const own = new Set(group);
    groups.push({ ...input, nodes: input.nodes.filter((node) => own.has(node.id)), lines: input.lines.filter((line) => own.has(line.hub)) });
  }
  return groups;
}

/**
 * One group from scratch. First only its skeleton: cards in two or more links, and the links that
 * join them. That is a small puzzle, so many starts are cheap. The rest then fans out around it.
 */
function solve(input: LayoutInput, seed: number, until: number): Spots {
  const full = modelOf(input, {});
  const random = randomFrom(seed);
  const core = new Set(full.nodes.filter((node) => !node.hub && node.edges.length > 1));
  const joins = (hub: Node) => hub.edges.filter((edge) => core.has(edge.card)).length;
  // Gates, and the labels over them, are part of the skeleton whatever they join.
  for (const node of full.nodes) if (node.hub && (joins(node) !== 1 || node.edges.some((edge) => edge.card.hub))) core.add(node);

  // Each piece of the skeleton keeps room for what will fan out around it.
  const pieces = [...core].map((source) => {
    const own = source.edges.filter((edge) => !core.has(source.hub ? edge.card : edge.hub)).length;
    const room = own ? (source.hub ? 46 + own * 13 : 40 + own * 17) : 0;
    return { source, own, node: { id: source.id, hub: source.hub, drop: source.drop, w: source.w + room * 1.7, h: source.h + room * 1.3 } };
  });
  const own = new Map(pieces.map((piece) => [piece.source, piece.own]));
  const skeleton = modelOf(
    {
      ...input,
      nodes: pieces.map((piece) => piece.node),
      lines: full.edges
        .filter((edge) => core.has(edge.hub) && core.has(edge.card))
        .map((edge) => ({ hub: edge.hub.id, card: edge.card.id, length: edge.want + own.get(edge.hub)! * 9 + own.get(edge.card)! * 9 })),
    },
    {}
  );
  skeleton.room = full.room;
  for (const node of skeleton.nodes) node.pack = [node];

  const big = full.nodes.length > 70;
  const wide = (input.tall ? 350 : 900) * full.room;
  const high = (input.tall ? 800 : 420) * full.room;
  const late = () => performance.now() > until;
  let best: { cost: number; clean: boolean; spots: Spots } | null = null;

  for (let pass = 0; pass < 4 && (!best || (!best.clean && !late())); pass++) {
    const starts: { cost: number; at: Point[] }[] = [];
    for (let i = 0; i < (big ? 8 : 14) + pass * 8 && (i < 2 || !late()); i++) {
      for (const node of skeleton.nodes) {
        node.x = (random() - 0.5) * wide;
        node.y = (random() - 0.5) * high;
      }
      const many = skeleton.nodes.length > 24;
      if (many) relax(skeleton, 250);
      anneal(skeleton, skeleton.nodes, Math.max(1100, skeleton.nodes.length * 40), many ? 0.5 : 1.5, random, false);
      starts.push({ cost: totalCost(skeleton), at: skeleton.nodes.map(({ x, y }) => [x, y]) });
    }
    starts.sort((a, b) => a.cost - b.cost);

    for (const start of starts.slice(0, big ? 2 : 6)) {
      if (best && late()) break;
      pieces.forEach(({ source }, i) => ([source.x, source.y] = start.at[i]));
      const placed = new Set(core);
      const fan = (from: Node, node: Node, reach: number) => {
        const taken = from.edges
          .map((edge) => (edge.hub === from ? edge.card : edge.hub))
          .filter((other) => placed.has(other))
          .map((other) => Math.atan2(other.y - from.y, other.x - from.x))
          .sort((a, b) => a - b);
        let angle = random() * TAU;
        let widest = -1;
        taken.forEach((at, i) => {
          const after = i + 1 < taken.length ? taken[i + 1] : taken[0] + TAU;
          if (after - at > widest) {
            widest = after - at;
            angle = (at + after) / 2;
          }
        });
        node.x = from.x + Math.cos(angle) * reach;
        node.y = from.y + Math.sin(angle) * reach;
        placed.add(node);
      };
      for (const node of full.nodes) if (core.has(node) && !node.hub) for (const edge of node.edges) if (!placed.has(edge.hub)) fan(node, edge.hub, edge.want);
      for (const node of full.nodes) if (node.hub) for (const edge of node.edges) if (!placed.has(edge.card)) fan(node, edge.card, edge.want);
      anneal(full, full.nodes, Math.max(4200, full.nodes.length * 60), 0.6, random, true);

      const { crossings, through, overlaps } = countTangles(full);
      const left = crossings + through + overlaps;
      const box = boundsOf(full.nodes);
      const zoom = Math.min(input.stage.w / box.w, input.stage.h / box.h, 1.6);
      const cost = left * 400 + totalCost(full) * 0.5 + 1400 / zoom;
      if (!best || cost < best.cost) best = { cost, clean: left === 0, spots: spotsOf(full.nodes) };
    }
  }
  return best!.spots;
}

const spotsOf = (nodes: Node[]): Spots => Object.fromEntries(nodes.map(({ id, x, y }) => [id, { x, y }]));

export function boundsOf(nodes: (LayoutNode & Spot)[]) {
  const x0 = Math.min(...nodes.map((node) => node.x - node.w / 2));
  const x1 = Math.max(...nodes.map((node) => node.x + node.w / 2));
  const y0 = Math.min(...nodes.map((node) => node.y + node.drop - node.h / 2));
  const y1 = Math.max(...nodes.map((node) => node.y + node.drop + node.h / 2));
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

const GAP_X = 40;
const GAP_Y = 30;

/** Groups with nothing in common go side by side and under each other, to fill the screen. */
function packGroups(groups: { spots: Spots; x0: number; y0: number; w: number; h: number }[], stage: { w: number; h: number }): Spots {
  const sorted = [...groups].sort((a, b) => b.h - a.h);
  const widest = Math.max(...sorted.map((group) => group.w));
  const inRow = sorted.reduce((sum, group) => sum + group.w + GAP_X, 0);
  let best: { zoom: number; w: number; columns: { w: number; h: number; groups: typeof groups }[] } | null = null;
  for (const deeper of [1, 1.2, 1.45, 2, 3]) {
    for (let k = 0; k <= 24; k++) {
      const limit = widest + (inRow - widest) * (k / 24);
      const columns: { w: number; h: number; groups: typeof groups }[] = [];
      for (const group of sorted) {
        let column = columns.find((item) => item.h + GAP_Y + group.h <= columns[0].h * deeper && group.w <= item.w * 1.15);
        if (!column) {
          const row = columns.reduce((sum, item) => sum + item.w + GAP_X, 0) + group.w;
          if (columns.length && row > limit) column = columns.reduce((a, b) => (b.h < a.h ? b : a));
        }
        if (column) {
          column.groups.push(group);
          column.h += GAP_Y + group.h;
          column.w = Math.max(column.w, group.w);
        } else columns.push({ groups: [group], w: group.w, h: group.h });
      }
      const w = columns.reduce((sum, column) => sum + column.w + GAP_X, -GAP_X);
      const h = Math.max(...columns.map((column) => column.h));
      const zoom = Math.min(stage.w / w, stage.h / h);
      if (!best || zoom > best.zoom) best = { zoom, w, columns };
    }
  }
  const out: Spots = {};
  let x = -best!.w / 2;
  for (const column of best!.columns) {
    let y = -column.h / 2;
    for (const group of column.groups) {
      const dx = x + (column.w - group.w) / 2 - group.x0;
      const dy = y - group.y0;
      for (const [id, spot] of Object.entries(group.spots)) out[id] = { x: spot.x + dx, y: spot.y + dy };
      y += group.h + GAP_Y;
    }
    x += column.w + GAP_X;
  }
  return out;
}

/** The whole web from scratch. The same links always give the same picture, unless time runs out. */
export function untangle(input: LayoutInput, budgetMs = 3500): Spots {
  if (!input.nodes.length) return {};
  const groups = groupsOf(input);
  // Work grows faster than size, so the large ones get most of the time. The small ones go first and
  // stop as soon as they are clear, which leaves what they didn't use to the large ones.
  const order = groups.map((group, i) => ({ group, i, weight: group.nodes.length ** 2 })).sort((a, b) => a.weight - b.weight);
  let left = order.reduce((sum, { weight }) => sum + weight, 0);
  const end = performance.now() + budgetMs;
  const solved: { spots: Spots; x0: number; y0: number; w: number; h: number }[] = [];
  for (const { group, i, weight } of order) {
    const now = performance.now();
    // On a busy computer even a small one may need a while.
    const spots = solve(group, 4242 + i, now + Math.max(((end - now) * weight) / left, budgetMs / 4));
    left -= weight;
    solved[i] = { spots, ...boundsOf(group.nodes.map((node) => ({ ...node, ...spots[node.id] }))) };
  }
  return packGroups(solved, input.stage);
}

/** Moves only these, to where their lines are clear and nothing lies over them. */
export function nudge(input: LayoutInput, spots: Spots, ids: ReadonlySet<string>): Spots {
  const model = modelOf(input, spots);
  const free = model.nodes.filter((node) => ids.has(node.id));
  anneal(model, free, free.length * 350, 0.5, randomFrom(11), false);
  return { ...spots, ...spotsOf(free) };
}

/** Finds places for what is new and leaves everything else where people put it. */
export function placeNew(input: LayoutInput, spots: Spots): Spots {
  const fresh = new Set(input.nodes.filter((node) => !spots[node.id]).map((node) => node.id));
  if (!fresh.size) return spots;
  const old = input.nodes.filter((node) => !fresh.has(node.id)).map((node) => ({ ...node, ...spots[node.id] }));
  const model = modelOf(input, spots);
  const placed = new Set(model.nodes.filter((node) => !fresh.has(node.id)));
  const waiting = model.nodes.filter((node) => fresh.has(node.id));
  // Outward from what is already there, so each one starts beside something it is joined to.
  for (let moved = true; moved; ) {
    moved = false;
    for (const node of waiting) {
      if (placed.has(node)) continue;
      const near = node.edges.map((edge) => (edge.hub === node ? edge.card : edge.hub)).filter((other) => placed.has(other));
      if (!near.length) continue;
      node.x = near.reduce((sum, other) => sum + other.x, 0) / near.length + 20;
      node.y = near.reduce((sum, other) => sum + other.y, 0) / near.length + 60;
      placed.add(node);
      moved = true;
    }
  }
  const apart = waiting.filter((node) => !placed.has(node));
  if (apart.length) {
    // Joined to nothing here: a tidy group of its own, under the rest.
    const ids = new Set(apart.map((node) => node.id));
    const alone = untangle({ ...input, nodes: input.nodes.filter((node) => ids.has(node.id)), lines: input.lines.filter((line) => ids.has(line.hub)) }, 600);
    const box = boundsOf(apart.map((node) => ({ ...node, ...alone[node.id] })));
    const rest = old.length ? boundsOf(old) : { x0: 0, y0: 0, w: 0, h: 0 };
    for (const node of apart) {
      node.x = alone[node.id].x - box.x0 - box.w / 2 + rest.x0 + rest.w / 2;
      node.y = alone[node.id].y - box.y0 + rest.y0 + rest.h + GAP_Y;
    }
  }
  // There can be little room left beside what it is joined to, so it gets a few tries.
  const free = waiting.filter((node) => !apart.includes(node));
  const start = spotsOf(free);
  let best = { cost: Infinity, spots: start };
  for (let seed = 5; free.length && seed < 9; seed++) {
    for (const node of free) Object.assign(node, start[node.id]);
    anneal(model, free, 1600, 1 + (seed - 5) * 0.4, randomFrom(seed), false);
    const cost = free.reduce((sum, node) => sum + costOf(model, node), 0);
    if (cost < best.cost) best = { cost, spots: spotsOf(free) };
  }
  for (const node of free) Object.assign(node, best.spots[node.id]);
  return { ...spots, ...spotsOf(waiting) };
}
