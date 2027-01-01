/**
 * Arrows between columns of bubbles. All that lead to one bubble run together as one line with one
 * point, each line has its own track between the columns, and a line that passes a column goes over it.
 */
export type Start = { from: string; to: string; /** The right of the label it starts at. */ x: number; y: number; column: number };
export type End = { id: string; x: number; y: number; column: number };
export type Route = { to: string; arrows: { from: string; d: string }[] };

export const TRACK = 14;
/** Beside the tracks: room to leave a bubble, and for the point. */
const BEFORE = 14;
const AFTER = 30;
export const LANE = 14;
const LANE_TOP = 8;
const BEND = 10;

type Lead = { from: number; to: string };

/** Which lines need a track between a column and the next, and how many go over one. */
export function roomFor(leads: Lead[], columnOf: (id: string) => number): { gap: number; lanes: number } {
  const between = new Map<number, Set<string>>();
  const over = new Set<string>();
  for (const { from, to } of leads) {
    const last = columnOf(to) - 1;
    for (const at of [from, last]) between.set(at, (between.get(at) ?? new Set()).add(to));
    if (from < last) over.add(to);
  }
  return { gap: BEFORE + AFTER + TRACK * Math.max(1, ...[...between.values()].map((set) => set.size)), lanes: over.size ? over.size * LANE + LANE_TOP : 0 };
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

type Line = { id: string; /** Heights at which it comes in from the left. */ ins: number[]; /** Where it leaves to the right, or over the top. */ out: number | null };

/** Left to right, so that as few lines as possible cross. */
function inOrder(lines: Line[]): Line[] {
  const spans = new Map(lines.map((line) => [line, [Math.min(...line.ins, line.out ?? -1), Math.max(...line.ins, line.out ?? -1)]]));
  const within = (y: number | null, line: Line) => y !== null && y > spans.get(line)![0] && y < spans.get(line)![1];
  const crossings = (left: Line, right: Line) => right.ins.filter((y) => within(y, left)).length + Number(within(left.out, right));
  const list = [...lines].sort((a, b) => (a.out ?? -1) - (b.out ?? -1));
  for (let turn = 0; turn < list.length; turn++) {
    for (let i = 0; i + 1 < list.length; i++) if (crossings(list[i + 1], list[i]) < crossings(list[i], list[i + 1])) [list[i], list[i + 1]] = [list[i + 1], list[i]];
  }
  return list;
}

/** `gaps` is the space after each column: where it starts and ends. */
export function routesOf(starts: Start[], ends: End[], gaps: { left: number; right: number }[]): Route[] {
  const lane = new Map<string, number>();
  const track = new Map<string, number>();
  gaps.forEach(({ left, right }, at) => {
    const lines = ends.flatMap((end): Line[] => {
      const own = starts.filter((start) => start.to === end.id);
      const ins = own.filter((start) => start.column === at).map((start) => start.y);
      const last = end.column - 1 === at;
      if (last && lane.has(end.id)) ins.push(lane.get(end.id)!);
      return ins.length ? [{ id: end.id, ins, out: last ? end.y : null }] : [];
    });
    const step = Math.min(TRACK, (right - left - BEFORE - AFTER) / Math.max(1, lines.length - 1));
    inOrder(lines).forEach((line, i) => {
      track.set(`${at}${line.id}`, left + BEFORE + i * step);
      // The first to go up goes highest, so those after it stay under it.
      if (line.out === null && !lane.has(line.id)) lane.set(line.id, LANE_TOP + lane.size * LANE);
    });
  });
  return ends.flatMap((end): Route[] => {
    const arrows = starts.filter((start) => start.to === end.id && start.column < end.column).map(({ from, x, y, column }) => {
      const out = track.get(`${column}${end.id}`)!;
      const into = track.get(`${end.column - 1}${end.id}`)!;
      const over: [number, number][] = column < end.column - 1 ? [[out, lane.get(end.id)!], [into, lane.get(end.id)!]] : [];
      return { from, d: bent([[x, y], [out, y], ...over, [into, end.y], [end.x, end.y]]) };
    });
    return arrows.length ? [{ to: end.id, arrows }] : [];
  });
}
