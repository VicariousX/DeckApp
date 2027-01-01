import { describe, expect, it } from "vitest";
import { choicesOf, isLinked, newColumn, toggleLink, type ComboCard, type ComboLock } from "./combos";
import {
  addToDraft, applyDraft, draftKind, draftNeeds, draftOf, guessKind, guessOutcome, linkCounts, outcomeOf, linkInDeck, linksForDeck,
  newDraft, removeFromDraft, toggleInDraft,
} from "./links";
import { waysOf } from "./ways";

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "" });
const combo = (id: string, ...parts: string[][]): ComboLock => ({
  id,
  name: id,
  updated_at: "",
  columns: parts.map((names, i) => ({ ...newColumn(`Piece ${"ABC"[i]}`), id: `${id}${i}`, cards: names.map(card) })),
});
const deck = (...names: string[]) => new Set(names);

describe("a link against a deck", () => {
  const goblins = combo("goblins", ["krenko"], ["staff"], ["altar", "bombardment", "prospector", "phyrexian"]);

  it("counts one of several as one part", () => {
    expect(linkInDeck(goblins, deck("krenko", "altar", "prospector"))).toMatchObject({ have: 2, need: 3, ready: false });
    expect(linkInDeck(goblins, deck("krenko", "staff", "altar"))).toMatchObject({ have: 3, need: 3, ready: true });
  });

  it("ignores empty parts, and is never ready with none", () => {
    expect(linkInDeck(combo("x", ["a"], []), deck("a"))).toMatchObject({ have: 1, need: 1 });
    expect(linkInDeck(combo("x", [], []), deck("a")).ready).toBe(false);
  });

  it("puts ready links first, then the closest, and drops ones that can't be played", () => {
    const list = [combo("far", ["a"], ["x"], ["y"]), combo("near", ["a"], ["x"]), combo("done", ["a"], ["b"]), combo("other", ["x"], ["y"]), combo("blue", ["a"], ["counterspell"])];
    const found = linksForDeck(list, deck("a", "b"), (c) => c.name !== "counterspell");
    expect(found.map((link) => link.combo.id)).toEqual(["done", "near", "far"]);
  });

  it("counts the links a card is in", () => {
    const list = [goblins, { ...combo("syn", ["altar"], ["krenko", "mons"]), kind: "synergy" as const }];
    expect(linkCounts(list).get("altar")).toBe(2);
  });
});

describe("a draft", () => {
  it("adds, swaps and toggles cards", () => {
    let draft = newDraft([card("a")]);
    draft = addToDraft(draft, card("b"));
    draft = addToDraft({ ...draft, swapFor: draft.parts[1].id }, card("c"));
    expect(draft.parts.map((part) => part.cards.map((c) => c.name))).toEqual([["a"], ["b", "c"]]);
    expect(draft.swapFor).toBeNull();
    expect(addToDraft(draft, card("c"))).toBe(draft);
    draft = toggleInDraft(draft, card("b"));
    expect(draft.parts[1].cards.map((c) => c.name)).toEqual(["c"]);
    expect(removeFromDraft(draft, draft.parts[1].id, "c").parts).toHaveLength(1);
  });

  it("holds one card, or two that are only enough together", () => {
    let draft = newDraft([card("krenko"), card("staff")]);
    draft = addToDraft({ ...draft, swapFor: draft.parts[1].id }, card("Mantle"));
    draft = addToDraft({ ...draft, joinTo: "mantle" }, card("Paruns"));
    const saved = applyDraft({ ...draft, result: "Infinite mana" });
    expect(saved.columns.map((column) => choicesOf(column).map((choice) => choice.map((c) => c.name)))).toEqual([[["krenko"]], [["staff"], ["Mantle", "Paruns"]]]);
    expect(applyDraft(draftOf(saved), saved).columns).toEqual(saved.columns);

    const has = (...names: string[]) => linkInDeck(saved, new Set(names));
    expect(has("krenko", "mantle")).toMatchObject({ have: 1, need: 2, ready: false });
    expect(has("krenko", "mantle").parts[1].cards.filter((item) => item.helps).map((item) => item.card.name)).toEqual(["staff", "Paruns"]);
    expect(has("krenko", "mantle", "paruns").ready).toBe(true);
    expect(waysOf(saved).map((way) => way.length)).toEqual([2, 3]);

    // With nothing left to choose between, they are parts like any other, and still go together.
    const picky = toggleLink(saved, "krenko", "staff");
    const plain = applyDraft(removeFromDraft(draftOf(picky), picky.columns[1].id, "staff"), picky);
    expect(plain.columns.map((column) => [column.cards.length, column.together])).toEqual([[1, undefined], [1, undefined], [1, undefined]]);
    expect(waysOf(plain)).toHaveLength(1);
  });

  it("says what is missing", () => {
    expect(draftNeeds(newDraft())).toBe("Add two cards to save");
    expect(draftNeeds(newDraft([card("a")]))).toBe("Add one more card to save");
    expect(draftNeeds(newDraft([card("a"), card("b")]))).toBe("Say what happens to save");
    expect(draftNeeds({ ...newDraft([card("a"), card("b")]), result: "Draws cards" })).toBe("");
  });

  it("guesses the kind until one is picked", () => {
    expect(guessKind("Infinite mana")).toBe("combo");
    expect(guessKind("Wins the game")).toBe("combo");
    expect(guessKind("Drawing cards")).toBe("synergy");
    expect(draftKind({ ...newDraft(), result: "Infinite mana", kind: "synergy" })).toBe("synergy");
  });

  it("asks how a new combo ends unless its result says so, and keeps that only on combos", () => {
    const two = { ...newDraft([card("a"), card("b")]), result: "Draws the deck", kind: "combo" as const };
    expect(draftNeeds(two)).toBe("Pick how it ends to save");
    expect(draftNeeds({ ...two, result: "Infinite mana" })).toBe("");
    const made = applyDraft({ ...two, outcome: "repeat" });
    expect(made).toMatchObject({ kind: "combo", outcome: "repeat" });
    expect(applyDraft({ ...draftOf(made), kind: "synergy" }, made)).not.toHaveProperty("outcome");
    expect(guessOutcome("Wins more often")).toBeUndefined();
    expect(outcomeOf({ ...made, outcome: undefined, name: "Wins the game" })).toBe("win");
    // Saved before it was asked for, so it can still be changed.
    expect(draftNeeds(draftOf(combo("old", ["a"], ["b"])))).toBe("");
  });

  it("opens and saves an older combo without changing it", () => {
    const old = combo("old", ["a"], ["b", "c"]);
    old.columns[1].face = 1;
    const saved = applyDraft(draftOf(old), old);
    expect(saved).toMatchObject({ id: "old", name: "old", kind: "combo" });
    expect(saved.columns).toEqual(old.columns);
    expect(saved.links).toBeUndefined();
  });

  it("keeps pairs that were unlinked by hand, and links new cards", () => {
    const old = toggleLink(combo("old", ["a"], ["b", "c"]), "a", "c");
    const saved = applyDraft(addToDraft(draftOf(old), card("d")), old);
    expect(isLinked(saved, "a", "c")).toBe(false);
    expect(isLinked(saved, "a", "b")).toBe(true);
    expect(isLinked(saved, "a", "d")).toBe(true);
  });
});
