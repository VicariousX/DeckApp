import { describe, expect, it } from "vitest";
import { factor, holdsIn, leavesOf, needsOf, type Terms, type Tree } from "./gates";

const all = () => true;
const link = (...parts: string[]): Terms => ({ parts: parts.map((part) => part.split("|").map((choice) => choice.split("&"))), works: all, picky: false });
const say = (tree: Tree): string => (tree.op ? `(${tree.parts.map(say).join(tree.op === "any" ? " or " : " + ")})` : tree.card);

/** Every set of these cards, and whether it is enough for one of the links. */
function sameAs(links: Terms[], tree: Tree) {
  const cards = [...new Set(links.flatMap((item) => item.parts.flat(2)))];
  for (let set = 0; set < 1 << cards.length; set++) {
    const has = (card: string) => Boolean(set & (1 << cards.indexOf(card)));
    const way = (item: Terms, at = 0, used: string[] = []): boolean =>
      at === item.parts.length || item.parts[at].some((choice) => choice.every((card) => has(card) && used.every((other) => item.works(other, card))) && way(item, at + 1, [...used, ...choice]));
    if (holdsIn(tree, has) !== links.some((item) => way(item))) return false;
  }
  return leavesOf(tree).sort().join() === cards.sort().join();
}

describe("what it takes, with and and or", () => {
  it("keeps one link as it was made", () => {
    expect(say(needsOf([link("krenko", "staff|mantle&paruns")]))).toBe("(krenko + (staff or (mantle + paruns)))");
  });

  it("says what combos share once", () => {
    expect(say(needsOf([link("a", "b"), link("a", "c"), link("a", "d")]))).toBe("(a + (b or c or d))");
    expect(say(needsOf([link("a", "b", "x"), link("a", "c", "x")]))).toBe("(a + x + (b or c))");
    expect(say(needsOf([link("a", "c"), link("a", "d"), link("b", "c"), link("b", "d")]))).toBe("((c or d) + (a or b))");
  });

  it("keeps combos with nothing in common apart, and one that holds another", () => {
    expect(say(needsOf([link("a", "b"), link("c", "d")]))).toBe("((a + b) or (c + d))");
    expect(say(needsOf([link("a", "b"), link("a", "b", "c")]))).toContain("c");
  });

  it("says what a card still needs", () => {
    expect(say(needsOf([link("a", "b|c&d"), link("a", "e"), link("x", "a")], "a"))).toBe("(b or (c + d) or e or x)");
    expect(say(needsOf([link("a", "b|c&d")], "c"))).toBe("(a + d)");
  });

  it("leaves out pairs that don't go together", () => {
    const picky: Terms = { ...link("basalt|grim", "gadgeteer|nyxbloom"), works: (a, b) => !(a === "grim" && b === "gadgeteer"), picky: true };
    const tree = needsOf([picky]);
    expect(sameAs([picky], tree)).toBe(true);
    expect(holdsIn(tree, (card) => card === "grim" || card === "gadgeteer")).toBe(false);
  });

  it("always means the same as the combos it was made from", () => {
    let s = 7;
    const pick = (n: number) => (s = (s * 16807) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const links = Array.from({ length: 1 + pick(4) }, () => {
        const pool = "abcdefgh".split("").sort(() => pick(3) - 1);
        return link(...Array.from({ length: 2 + pick(2) }, () => Array.from({ length: 1 + pick(2) }, () => pool.splice(0, 1 + (pick(4) === 0 ? 1 : 0)).join("&")).filter(Boolean).join("|")).filter(Boolean));
      });
      const tree = needsOf(links);
      if (!sameAs(links, tree)) throw new Error(`${JSON.stringify(links.map((item) => item.parts))} became ${say(tree)}`);
    }
  });

  it("handles nothing", () => expect(leavesOf(factor([]))).toEqual([]));
});
