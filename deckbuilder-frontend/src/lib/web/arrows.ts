/**
 * Arrows between columns of bubbles. All that lead to one bubble run together as one line with one
 * point, and each line has its own track between the columns. A line that has to get past a column goes
 * between two of its bubbles, under it or over it, whichever is shortest.
 */
export type Start = { from: string; to: string; /** The right of the label it starts at. */ x: number; y: number; column: number };
/** A bubble where it stands. Arrows come in at `x`, `y`. */
export type Stand = { id: string; column: number; x: number; y: number; top: number; bottom: number };
export type Route = { to: string; arrows: { from: string; d: string }[] };
/** How many lines run over everything (`top`), right above a bubble (its id) or under the last of a column (`under:` and its id). */
export type Room = Record<string, number>;

export const TRACK = 14;
export const LANE = 14;
/** Beside the tracks: room to leave a bubble, and for the point. */
const BEFORE = 14;
const AFTER = 30;
const BEND = 10;
/** From a bubble to the first line over or under it. */
const CLEAR = 14;
/** Over the top is out of sight once a person scrolls down, so it has to save more than this. */
const OVER_COST = 150;
export const TOP = "top";
export const under = (id: string) => `under:${id}`;

/** How wide the space between columns has to be for the lines that may run there. */
export function gapFor(leads: { from: number; to: string }[], columnOf: (id: string) => number): number {
  const between = new Map<number, Set<string>>();
  for (const { from, to } of leads) for (let at = from; at < columnOf(to); at++) between.set(at, (between.get(at) ?? new Set()).add(to));
  return BEFORE + AFTER + TRACK * Math.max(1, ...[...between.values()].map((set) => set.size));
}

/** A line through these points with its corners rounded. */
function bent(points: [number, number][]): string {
  const way = points.filter(([x, y], i) => !i || Math.abs(x - points[i - 1][0]) + Math.abs(y - points[i - 1][1]) > 0.5);
  let d = `M${way[0].join(" ")}`;
  for (let i = 1; i < way.length - 1; i++) {
    const [[ax, ay], [x, y], [bx, by]] = [way[i - 1], way[i], way[i + 1]];
    const r = Math.min(BEND, Math.hypot(x - ax, y - ay) / 2, Math.hypot(bx - x, by - y) / 2);
    d += `L${x + Math.sign(ax - x) * r} ${y + Math.sign(ay - y) * r}Q${x} ${y} ${x + Math.sign(bx - x) * r} ${y + Math.sign(by - y) * r}`;
  }
  return `${d}L${way.at(-1)!.join(" ")}`;
}

type Line = { id: string; /** Heights at which it comes in from the left. */ ins: number[]; /** Where it goes on to the right. */ out: number };

const spanOf = ({ ins, out }: Omit<Line, "id">) => [Math.min(...ins, out), Math.max(...ins, out)];

/** Left to right, so that as few lines as possible cross. Also says how many still do. */
function inOrder(lines: Line[]): { list: Line[]; crossed: number } {
  const spans = new Map(lines.map((line) => [line, spanOf(line)]));
  const within = (y: number, line: Line) => y > spans.get(line)![0] && y < spans.get(line)![1];
  const crossings = (left: Line, right: Line) => right.ins.filter((y) => within(y, left)).length + Number(within(left.out, right));
  const list = [...lines].sort((a, b) => a.out - b.out);
  for (let turn = 0; turn < list.length; turn++) {
    for (let i = 0; i + 1 < list.length; i++) if (crossings(list[i + 1], list[i]) < crossings(list[i], list[i + 1])) [list[i], list[i + 1]] = [list[i + 1], list[i]];
  }
  return { list, crossed: list.reduce((sum, left, i) => sum + list.slice(i + 1).reduce((n, right) => n + crossings(left, right), 0), 0) };
}

type Way = { key: string; y: number; cost: number };

/** `gaps` is the space after each column: where it starts and ends. */
export function routesOf(starts: Start[], stands: Stand[], gaps: { left: number; right: number }[]): { routes: Route[]; room: Room } {
  const columns = gaps.map((_, column) => stands.filter((stand) => stand.column === column).sort((a, b) => a.top - b.top));
  const ceiling = Math.min(...stands.map((stand) => stand.top));
  /** The ways past a column. */
  const ways = columns.map((column): Way[] => [
    { key: TOP, y: ceiling - CLEAR, cost: OVER_COST },
    ...column.slice(1).map((stand, i) => ({ key: stand.id, y: (column[i].bottom + stand.top) / 2, cost: 0 })),
    ...column.slice(-1).map((stand) => ({ key: under(stand.id), y: stand.bottom + CLEAR, cost: 0 })),
  ]);

  const trips = stands.flatMap((end) => {
    const own = starts.filter((start) => start.to === end.id && start.column < end.column);
    if (!own.length) return [];
    const first = Math.min(...own.map((start) => start.column));
    /** In each space it runs through: what comes in, and where it goes on. */
    const legs = (heights: number[]) =>
      Array.from({ length: end.column - first }, (_, i) => ({
        at: first + i,
        ins: [...(i ? [heights[i - 1]] : []), ...own.filter((start) => start.column === first + i).map((start) => start.y)],
        out: heights[i] ?? end.y,
      }));
    let best: { cost: number; list: Way[] } = { cost: Infinity, list: [] };
    const tryOut = (list: Way[]) => {
      if (list.length < end.column - 1 - first) return ways[first + 1 + list.length].forEach((way) => tryOut([...list, way]));
      const length = legs(list.map((way) => way.y)).reduce((sum, leg) => sum + spanOf(leg)[1] - spanOf(leg)[0], 0);
      // Going on over the next column as well doesn't cost again.
      const cost = length + list.reduce((sum, way, i) => sum + (list[i - 1]?.key === way.key ? 0 : way.cost), 0);
      if (cost < best.cost) best = { cost, list };
    };
    tryOut([]);
    return [{ end, own, first, legs, keys: best.list.map((way) => way.key) }];
  });

  /** Which lines run side by side, top to bottom. */
  const lanes = new Map<string, string[]>();
  for (const { end, keys } of [...trips].sort((a, b) => a.end.y - b.end.y)) for (const key of new Set(keys)) lanes.set(key, [...(lanes.get(key) ?? []), end.id]);
  const heightOf = new Map(ways.flat().map((way) => [way.key, way.y]));
  const heights = ({ end, keys }: (typeof trips)[number]) =>
    keys.map((key) => {
      const side = lanes.get(key)!;
      const nth = side.indexOf(end.id);
      const shift = key === TOP ? nth - side.length + 1 : key.startsWith("under:") ? nth : nth - (side.length - 1) / 2;
      return heightOf.get(key)! + shift * LANE;
    });
  const arrange = () => {
    const placed = trips.map((trip) => ({ ...trip, heights: heights(trip) }));
    const spaces = gaps.map((_, at) => inOrder(placed.flatMap((trip) => trip.legs(trip.heights).filter((leg) => leg.at === at).map((leg) => ({ id: trip.end.id, ins: leg.ins, out: leg.out })))));
    return { placed, spaces, crossed: spaces.reduce((sum, space) => sum + space.crossed, 0) };
  };
  let made = arrange();
  for (const side of lanes.values()) {
    for (let i = 0; i + 1 < side.length; i++) {
      [side[i], side[i + 1]] = [side[i + 1], side[i]];
      const next = arrange();
      if (next.crossed < made.crossed) {
        made = next;
        i = -1;
      } else [side[i], side[i + 1]] = [side[i + 1], side[i]];
    }
  }

  const track = new Map<string, number>();
  made.spaces.forEach(({ list }, at) => {
    const { left, right } = gaps[at];
    const step = Math.min(TRACK, (right - left - BEFORE - AFTER) / Math.max(1, list.length - 1));
    list.forEach((line, i) => track.set(`${at} ${line.id}`, left + BEFORE + i * step));
  });
  const routes = made.placed.map(({ end, own, first, heights }): Route => ({
    to: end.id,
    arrows: own.map(({ from, x, y, column }) => {
      const points: [number, number][] = [[x, y]];
      let height = y;
      for (let at = column; at < end.column; at++) {
        const next = heights[at - first] ?? end.y;
        points.push([track.get(`${at} ${end.id}`)!, height], [track.get(`${at} ${end.id}`)!, next]);
        height = next;
      }
      return { from, d: bent([...points, [end.x, end.y]]) };
    }),
  }));
  return { routes, room: Object.fromEntries([...lanes].map(([key, side]) => [key, side.length])) };
}
