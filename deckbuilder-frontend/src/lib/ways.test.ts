import { describe, expect, it } from "vitest";
import { newColumn, toggleLink, type ComboCard, type ComboLock } from "./combos";
import { linkInDeck } from "./links";
import { allWays, clashesIn, hasSwaps, notWith, waysOf, worksIn } from "./ways";

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "" });
const combo = (...parts: string[][]): ComboLock => ({
  id: "m",
  name: "Infinite mana",
  updated_at: "",
  columns: parts.map((names, i) => ({ ...newColumn(), id: `p${i}`, cards: names.map(card) })),
});
/** Basalt works with all four, Grim with only the last two. */
const monoliths = [["grim", "gadgeteer"], ["grim", "forsaken"]].reduce(
  (now, [a, b]) => toggleLink(now, a, b),
  combo(["basalt", "grim"], ["gadgeteer", "forsaken", "nyxbloom", "reflection"])
);

describe("ways through a link", () => {
  it("leaves out pairs that don't go together", () => {
    expect(allWays(monoliths)).toBe(8);
    expect(waysOf(monoliths).map((way) => way.map((c) => c.name).join("+"))).toEqual([
      "basalt+gadgeteer", "basalt+forsaken", "basalt+nyxbloom", "basalt+reflection", "grim+nyxbloom", "grim+reflection",
    ]);
    expect(notWith(monoliths, "grim").map((c) => c.name)).toEqual(["gadgeteer", "forsaken"]);
    expect(clashesIn([card("grim"), card("forsaken")], worksIn(monoliths))).toHaveLength(1);
  });

  it("takes every pair as working until someone says otherwise, whatever the case of the ids", () => {
    expect(waysOf(combo(["a", "b"], ["c"]))).toHaveLength(2);
    const back = toggleLink(monoliths, "GRIM", "Forsaken");
    expect(worksIn(back)("grim", "forsaken")).toBe(true);
    expect(hasSwaps(combo(["a"], ["c"]))).toBe(false);
    expect(waysOf(combo())).toEqual([]);
  });
});

describe("a deck whose cards don't go together", () => {
  const helpers = (names: string[]) => {
    const link = linkInDeck(monoliths, new Set(names));
    return { ready: link.ready, have: link.have, helps: link.parts.flatMap((part) => part.cards.filter((item) => item.helps).map((item) => item.card.name)) };
  };

  it("is not ready, and any card that would finish it is offered", () => {
    expect(helpers(["grim", "forsaken"])).toEqual({ ready: false, have: 1, helps: ["basalt", "nyxbloom", "reflection"] });
    expect(helpers(["grim"])).toEqual({ ready: false, have: 1, helps: ["nyxbloom", "reflection"] });
    expect(helpers(["grim", "forsaken", "nyxbloom"])).toEqual({ ready: true, have: 2, helps: [] });
  });
});
