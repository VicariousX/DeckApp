import { describe, expect, it } from "vitest";
import { newColumn, toggleLink, type ComboCard, type ComboLock } from "../combos";
import { waysOf, worksIn } from "../ways";
import { applyStep, cutPairs, firstOf, isWhole, planAmong, planIn, settled, type Plan } from "./edit";

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "" });
const link = (parts: string[], kind: "combo" | "synergy" = "combo"): ComboLock => ({
  id: "l", name: "Infinite mana", kind, updated_at: "", columns: parts.map((names, i) => ({ ...newColumn(), id: `p${i}`, cards: [...names].map(card) })),
});
const parts = (combo: ComboLock) => combo.columns.map((part) => part.cards.map((item) => item.name).join(""));
const says = (plan: Plan | null) => plan && ("says" in plan ? plan.says : plan.blocked);
const drop = (combo: ComboLock, name: string, at: { card?: string; near?: string }) => {
  const plan = planIn(combo, card(name), at);
  return plan && "step" in plan ? parts(applyStep(combo, plan.step, card(name))) : null;
};

describe("dropping a card on a combo", () => {
  it("makes it a part of its own, or another choice beside the card it lands on", () => {
    expect(drop(link(["a", "b"]), "c", { near: "a" })).toEqual(["a", "b", "c"]);
    expect(drop(link(["a", "b"]), "c", { card: "a" })).toEqual(["ac", "b"]);
    expect(says(planIn(link(["a", "b"]), card("c"), { card: "a" }))).toBe("Or, instead of a");
  });

  it("moves a card inside it, and never leaves it with one part", () => {
    expect(drop(link(["ac", "b"]), "c", { card: "a" })).toEqual(["a", "b", "c"]);
    expect(drop(link(["ac", "b"]), "c", { card: "b" })).toEqual(["a", "bc"]);
    expect(drop(link(["a", "b", "c"]), "c", { card: "b" })).toEqual(["a", "bc"]);
    expect(drop(link(["a", "b"]), "a", { card: "b" })).toBeNull();
    expect(drop(link(["a", "b"]), "a", { near: "b" })).toBeNull();
  });
});

it("puts a card on the nearest side of a synergy, which has no third part", () => {
  expect(drop(link(["a", "b"], "synergy"), "c", { near: "b" })).toEqual(["a", "bc"]);
  expect(drop(link(["ac", "b"], "synergy"), "c", { card: "a" })).toBeNull();
});

it("cuts a pair, joins it again, and refuses to cut the last way", () => {
  const cut = cutPairs(link(["ac", "b"]), ["c"], ["b"])!;
  expect([worksIn(cut)("c", "b"), worksIn(cut)("a", "b")]).toEqual([false, true]);
  const plan = planIn(cut, card("c"), { card: "b" });
  expect(says(plan)).toBe("c works with b");
  expect(worksIn(applyStep(cut, (plan as { step: { do: "pair"; card: string } }).step, card("c")))("c", "b")).toBe(true);
  expect(cutPairs(link(["a", "b"]), ["a"], ["b"])).toBeNull();
  // A card that is new goes with everything, also where pairs were picked by hand.
  const more = applyStep(toggleLink(link(["ac", "b"]), "c", "b"), { do: "part" }, card("d"));
  expect([worksIn(more)("d", "a"), worksIn(more)("d", "c"), worksIn(more)("c", "b")]).toEqual([true, true, false]);
});

it("can keep a new link once it has two cards and a name, and the name says what it is", () => {
  const first = firstOf(card("a"));
  const two = applyStep(first, { do: "part" }, card("b"));
  expect([isWhole(first), isWhole(two), isWhole({ ...two, name: "Draws" })]).toEqual([false, false, true]);
  expect(settled({ ...two, name: "Draws cards" })).toMatchObject({ kind: "synergy" });
  expect(settled({ ...two, name: "Infinite mana" })).toMatchObject({ kind: "combo", outcome: "repeat" });
});

describe("a bubble with several combos", () => {
  const as = (id: string, parts: string[]) => ({ ...link(parts), id });
  const both = [as("m", ["a", "b"]), as("n", ["a", "c"])];
  const plan = (name: string, at: Parameters<typeof planAmong>[2], combos = both) => {
    const made = planAmong(combos, card(name), at);
    return made && "step" in made ? [made.step.do, made.links, made.says] : made;
  };

  it("takes a card into every combo with the card it lands on, and into one on that one's line", () => {
    expect(plan("d", { card: "a" })).toEqual(["beside", ["m", "n"], "Or, instead of a, in 2 combos"]);
    expect(plan("d", { card: "b" })).toEqual(["beside", ["m"], "Or, instead of b"]);
    expect(plan("d", { tie: ["n"] })).toEqual(["part", ["n"], "Needed with a and c"]);
  });

  it("starts another way beside them, and fills the one that was started", () => {
    expect(plan("d", {})).toEqual(["way", undefined, "Another way to Infinite mana"]);
    expect(plan("a", { own: true })).toBeNull();
    expect(plan("d", {}, [as("o", ["e"]), ...both])).toEqual(["part", ["o"], "Needed with e"]);
    expect(plan("d", { card: "e" }, [as("o", ["e"]), ...both])).toEqual(["part", ["o"], "Needed with e"]);
  });

  it("saves the new one as what the others are", () => {
    expect(settled({ ...link(["a", "b"]), name: "Big turn" }, { ...link(["a", "c"]), outcome: "win" })).toMatchObject({ kind: "combo", outcome: "win" });
  });
});

describe("a pair that stands in for one card", () => {
  const pairOn = (combo: ComboLock, name: string, onto: string) => {
    const plan = planIn(combo, card(name), { card: onto, with: true });
    return plan && "step" in plan ? { says: plan.says, step: plan.step.do, next: applyStep(combo, plan.step, card(name)) } : null;
  };
  const ways = (combo: ComboLock) => waysOf(combo).map((way) => way.map((item) => item.name).sort().join(""));

  it("is made on the right half of a card that is one of several choices", () => {
    const made = pairOn(link(["a", "bc"]), "d", "c")!;
    expect(made.says).toBe("Together with c, instead of b");
    expect(ways(made.next)).toEqual(["ab", "acd"]);
    expect(ways(pairOn(made.next, "e", "c")!.next)).toEqual(["ab", "acde"]);
    // Taken apart again, the other is a choice by itself.
    expect(ways(applyStep(made.next, { do: "out" }, card("d")))).toEqual(["ab", "ac"]);
  });

  it("can take its second card from another part, as long as two parts are left", () => {
    expect(ways(pairOn(link(["a", "bc", "d"]), "d", "c")!.next)).toEqual(["ab", "acd"]);
    expect(pairOn(link(["bc", "d"]), "d", "c")).toBeNull();
    expect(ways(pairOn(link(["a", "bcd"]), "d", "c")!.next)).toEqual(["ab", "acd"]);
  });

  it("is one more part where there is nothing to choose between", () => {
    expect(pairOn(link(["a", "b"]), "c", "b")).toMatchObject({ step: "part", says: "Needed with b" });
  });

  it("works with cards whose pairs were picked by hand, and in a bubble with several combos", () => {
    const picky = toggleLink(link(["ae", "bc"]), "e", "b");
    expect(ways(pairOn(picky, "d", "c")!.next)).toEqual(["ab", "acd", "cde"]);
    const among = planAmong([{ ...link(["a", "bc"]), id: "m" }, { ...link(["a", "f"]), id: "n" }], card("d"), { card: "c", with: true });
    expect(among).toMatchObject({ step: { do: "join", card: "c" }, links: ["m"] });
  });
});
