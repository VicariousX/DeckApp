import { expect, it } from "vitest";
import { gapFor, routesOf, type Stand, type Start } from "./arrows";

const stand = (id: string, column: number, top: number, bottom: number): Stand => ({ id, column, x: column * 300 - 10, y: top + 34, top, bottom });
const stands = [stand("a", 0, 100, 500), stand("b", 0, 520, 1200), stand("lands", 1, 100, 700), stand("deaths", 1, 730, 900), stand("creatures", 2, 100, 500), stand("artifacts", 2, 600, 1100), stand("mana", 2, 1120, 1300)];
const start = (from: string, to: string, y: number, column = 0): Start => ({ from, to, x: 200 + column * 300, y, column });
const gaps = [{ left: 200, right: 290 }, { left: 500, right: 590 }];
const pointsOf = (d: string) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

it("brings all that leads to one bubble to the same point", () => {
  const { routes } = routesOf([start("a", "lands", 150), start("b", "lands", 600), start("a", "creatures", 180), start("lands", "creatures", 180, 1)], stands, gaps);
  expect(routes.map(({ to, arrows }) => [to, arrows.length])).toEqual([["lands", 2], ["creatures", 2]]);
  for (const { to, arrows } of routes) for (const { d } of arrows) expect(pointsOf(d).at(-1)).toEqual([stands.find((item) => item.id === to)!.x, 134]);
});

it("goes past a column the shortest way, and over it only when that is it", () => {
  const room = (from: string, to: string, y: number) => routesOf([start(from, to, y)], stands, gaps).room;
  expect(room("a", "creatures", 180)).toEqual({ top: 1 });
  expect(room("b", "artifacts", 600)).toEqual({ deaths: 1 });
  expect(room("b", "mana", 1100)).toEqual({ "under:deaths": 1 });
  expect(room("a", "lands", 180)).toEqual({});
});

it("never runs through a bubble", () => {
  const all = [start("a", "lands", 150), start("a", "creatures", 190), start("b", "creatures", 600), start("b", "artifacts", 640), start("b", "deaths", 680), start("lands", "artifacts", 200, 1)];
  for (const { arrows } of routesOf(all, stands, gaps).routes) {
    for (const { d } of arrows) {
      const points = pointsOf(d);
      points.slice(1).forEach(([x, y], i) => {
        const [px, py] = points[i];
        for (const { column, top, bottom } of stands) {
          const [left, right] = [column * 300 - 10, column * 300 + 200];
          if (column && Math.max(px, x) > left + 6 && Math.min(px, x) < left) expect(y > top && y < bottom && Math.abs(py - y) < 1, d).toBe(false);
          if (px === x && py !== y) expect(x > left && x < right).toBe(false);
        }
      });
    }
  }
});

it("makes room for the lines there are", () => {
  const columnOf = (id: string) => stands.find((item) => item.id === id)!.column;
  expect(gapFor([{ from: 0, to: "lands" }, { from: 0, to: "creatures" }], columnOf)).toBeGreaterThan(gapFor([{ from: 0, to: "lands" }], columnOf));
});
