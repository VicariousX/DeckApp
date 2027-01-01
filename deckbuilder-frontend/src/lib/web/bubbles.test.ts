import { describe, expect, it } from "vitest";
import { newColumn, type ComboCard, type ComboLock } from "../combos";
import { CARD_R, drawBubble } from "./bubbleLayout";
import { bubblesOf } from "./bubbles";
import { webGraph } from "./graph";

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "" });
const link = (id: string, name: string, kind: "combo" | "synergy", ...parts: string[][]): ComboLock => ({
  id, name, kind, updated_at: "", columns: parts.map((names, i) => ({ ...newColumn(), id: `${id}-${i}`, cards: names.map(card) })),
});
const many = (at: string, n: number) => Array.from({ length: n }, (_, i) => `${at}${i}`);

const combos = [
  link("a", "Infinite mana", "combo", ["basalt"], ["rings"]),
  link("b", "Infinite mana", "combo", ["basalt", "grim"], ["power"]),
  link("c", "infinite mana", "combo", ["druid"], ["vizier"]),
  link("d", "Goblins", "combo", ["krenko"], ["staff"], ["altar", "prospector", "ashnod"]),
  link("e", "Pings", "synergy", ["krenko"], ["tremors", "purphoros"]),
  link("f", "Artifacts", "synergy", many("feeds", 40), many("gains", 16)),
  { ...link("g", "Draw", "combo", ["x"], ["y", "z"]), columns: [{ ...newColumn(), id: "g0", cards: [card("x")] }, { ...newColumn(), id: "g1", cards: ["y", "z", "w"].map(card), together: [["y", "z"]] }] },
];
const graph = webGraph(combos);
const bubble = (name: string) => bubblesOf(graph).find((item) => item.outcome.name === name)!;
const ties = (name: string) => bubble(name).ties.map((tie) => [...tie.nodes].sort().join("+")).sort();

describe("bubbles", () => {
  it("have one line for each pair that gives the result", () => {
    expect(ties("Infinite mana")).toEqual(["basalt+power", "basalt+rings", "druid+vizier", "grim+power"]);
    expect(bubble("Infinite mana").ways).toBe(4);
    expect(bubble("Infinite mana").ties.find((tie) => tie.nodes.includes("vizier"))!.links).toEqual(["c"]);
  });

  it("join three cards once, with their swaps in a cluster", () => {
    const { nodes, ties: own, ways } = bubble("Goblins");
    expect(nodes.map((node) => node.cards.length).sort()).toEqual([1, 1, 3]);
    expect([own.length, own[0].nodes.length, ways]).toEqual([1, 3, 3]);
    expect(ties("Draw")).toEqual(["w+x", "x+y+z"]);
  });

  it("show a card in every bubble it has a part in, and no card twice in one", () => {
    expect(bubblesOf(graph).filter((item) => item.nodes.some((node) => node.cards.includes("krenko"))).map((item) => item.outcome.name)).toEqual(["Goblins", "Pings"]);
    for (const { nodes, outcome } of bubblesOf(graph)) {
      expect(nodes.flatMap((node) => node.cards).sort()).toEqual([...outcome.cards].sort());
    }
  });

  it("keep pairs apart that don't work together", () => {
    const picky = { ...link("p", "Mana", "combo", ["basalt", "grim"], ["rings", "power"]), links: [{ a: "basalt", b: "rings" }, { a: "grim", b: "power" }] };
    expect(bubblesOf(webGraph([picky]))[0].ties.map((tie) => tie.nodes.join("+"))).toEqual(["basalt+rings", "grim+power"]);
  });

  it.each([1300, 330])("are drawn without cards over each other, %d wide", (width) => {
    for (const item of bubblesOf(graph)) {
      const { nodes, w, h } = drawBubble(item, width);
      const spots = nodes.flatMap((node) => node.cards.map((one) => ({ x: node.x + one.x, y: node.y + one.y })));
      expect(spots).toHaveLength(item.outcome.cards.length);
      spots.forEach((a, i) => {
        expect(a.x >= CARD_R && a.x <= w - CARD_R && a.y >= CARD_R && a.y <= h - CARD_R).toBe(true);
        for (const b of spots.slice(i + 1)) expect(Math.abs(a.x - b.x) >= 110 || Math.abs(a.y - b.y) >= 100).toBe(true);
      });
      if (item.outcome.name !== "Artifacts") expect(w).toBeLessThanOrEqual(width + 30);
    }
  });
});
