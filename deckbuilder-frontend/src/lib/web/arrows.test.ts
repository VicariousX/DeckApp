import { expect, it } from "vitest";
import { roomFor, routesOf, type End, type Start } from "./arrows";

const ends: End[] = [{ id: "lands", x: 290, y: 130, column: 1 }, { id: "creatures", x: 590, y: 130, column: 2 }, { id: "mana", x: 590, y: 400, column: 2 }];
const start = (from: string, to: string, y: number, column = 0): Start => ({ from, to, x: 200 + column * 300, y, column });
const gaps = [{ left: 210, right: 294 }, { left: 510, right: 594 }];
const xsOf = (d: string) => [...d.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
const ysOf = (d: string) => [...d.matchAll(/[ML]-?[\d.]+ (-?[\d.]+)/g)].map((m) => Number(m[1]));

it("brings all that leads to one bubble to the same point, on one track", () => {
  const routes = routesOf([start("a", "lands", 150), start("b", "lands", 500), start("a", "creatures", 180), start("b", "creatures", 530), start("lands", "creatures", 180, 1), start("a", "mana", 210)], ends, gaps);
  expect(routes.map(({ to, arrows }) => [to, arrows.length])).toEqual([["lands", 2], ["creatures", 3], ["mana", 1]]);
  for (const { to, arrows } of routes) for (const { d } of arrows) expect(d.endsWith(`L${ends.find((end) => end.id === to)!.x} ${ends.find((end) => end.id === to)!.y}`)).toBe(true);
  // The two that pass a column go over it on lanes of their own, above every bubble.
  const tops = routes.slice(1).map(({ arrows }) => Math.min(...ysOf(arrows[0].d)));
  expect(new Set(tops).size).toBe(2);
  expect(Math.max(...tops)).toBeLessThan(40);
});

it("stays between the columns", () => {
  const all = [start("a", "lands", 150), start("a", "creatures", 180), start("a", "mana", 210)];
  for (const { arrows } of routesOf(all, ends, gaps)) for (const x of xsOf(arrows[0].d).slice(1, 3)) expect(x > 210 && x < 294).toBe(true);
});

it("makes room for the lines there are", () => {
  const columnOf = (id: string) => ends.find((end) => end.id === id)!.column;
  expect(roomFor([{ from: 0, to: "lands" }], columnOf).lanes).toBe(0);
  const more = roomFor([{ from: 0, to: "lands" }, { from: 0, to: "creatures" }, { from: 0, to: "mana" }], columnOf);
  expect(more.lanes).toBeGreaterThan(28);
  expect(more.gap).toBeGreaterThan(roomFor([{ from: 0, to: "lands" }], columnOf).gap);
});
