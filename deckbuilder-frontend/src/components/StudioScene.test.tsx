import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { litStage } from "../theme/cast";
import type { SceneStyle } from "../theme/scene";
import { StudioScene } from "./StudioScene";

const colors = ["#1f7a45", "#0e68ab", "#c4322f"];
const draw = (style: SceneStyle, size: number, seed: number, tall = false) =>
  render(<StudioScene scene={{ style, strength: 60, size, seed }} colors={colors} stage={litStage(0, "tan", colors)} tall={tall} />).container;

type Piece = [number, number, number, number];
const side = ([ax, ay, bx, by]: Piece, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
const cross = (a: Piece, b: Piece) =>
  side(a, b[0], b[1]) * side(a, b[2], b[3]) < -1 && side(b, a[0], a[1]) * side(b, a[2], a[3]) < -1;

describe("Contours", () => {
  it("never crosses its lines, however far apart they are", () => {
    for (const [size, seed, tall] of [[0, 0, false], [100, 0, false], [100, 3, true]] as const) {
      const pieces = [...draw("contours", size, seed, tall).querySelectorAll("path")].flatMap((path) =>
        [...path.getAttribute("d")!.matchAll(/M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/g)].map((match) => match.slice(1).map(Number) as Piece)
      );
      expect(pieces.length).toBeGreaterThan(300);
      const crossed = pieces.filter((a, index) => pieces.slice(index + 1).some((b) => Math.abs(a[0] - b[0]) < 30 && Math.abs(a[1] - b[1]) < 30 && cross(a, b)));
      expect(crossed).toEqual([]);
    }
  });
});

describe("Stained glass", () => {
  it("fills the whole page at full reach, and leaves the middle clear at less", () => {
    const facets = (size: number, tall: boolean) => [...draw("glass", size, 0, tall).querySelectorAll("path")];
    expect(facets(100, false)).toHaveLength(10 * 6 * 2);
    expect(facets(100, true)).toHaveLength(5 * 10 * 2);
    for (const facet of facets(100, false)) expect(Number(facet.getAttribute("fill-opacity"))).toBeGreaterThan(0.1);
    expect(facets(50, false).length).toBeLessThan(10 * 6 * 2);
  });
});
