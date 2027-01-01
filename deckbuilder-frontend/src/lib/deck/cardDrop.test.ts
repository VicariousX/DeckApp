import { describe, expect, it } from "vitest";
import type { DeckBoard, DeckCard, DeckTag } from "../../types/deck";
import { buildGroups, sortCards } from "./boardHelpers";
import { boardDropId, dropCards, groupDropId, inOrder, listColDropId, parseDropId, planDrop, takePlace, UNTAGGED, type DropContext, type DropPlan } from "./cardDrop";
import { stepLayout } from "./columnLayout";
import { gapAt } from "./dropSpot";

const card = (id: string, sort_order: number, extra: Partial<DeckCard> = {}) =>
  ({ id, oracle_id: `o-${id}`, name: id, type_line: "Creature", quantity: 1, board: "main", sort_order, tag_ids: [], ...extra }) as DeckCard;
const ramp = { id: "ramp", name: "Ramp" } as DeckTag;
const draw = { id: "draw", name: "Draw" } as DeckTag;

const context = (extra: Partial<DropContext> = {}): DropContext => ({
  groupMode: "tag",
  tags: [ramp, draw],
  ownOrder: true,
  columnOf: () => "col-default",
  columnName: () => "Combo",
  ...extra,
});
const plan = (cards: DeckCard[], drop: string, extra?: Partial<DropContext>, anchor?: DropPlan["anchor"]) =>
  planDrop(cards, parseDropId(drop)!, anchor, context(extra)) as DropPlan;
const order = (cards: DeckCard[], board: DeckBoard = "main") => sortCards(cards.filter((c) => c.board === board)).map((c) => c.id).join("");

describe("what a drop means", () => {
  it("reads drop ids back, and nothing else", () => {
    expect(parseDropId(boardDropId("maybe"))).toEqual({ kind: "board", board: "maybe" });
    expect(parseDropId(listColDropId("main", "col-1:x"))).toEqual({ kind: "listcol", board: "main", colId: "col-1:x" });
    expect(parseDropId(groupDropId("side", "Creature"))).toEqual({ kind: "group", board: "side", groupKey: "Creature" });
    for (const bad of [null, "", "board:attic", "group:main", "card:1"]) expect(parseDropId(bad)).toBeNull();
  });

  it("adds the tag of the column, and moves the card when the column is on another board", () => {
    expect(plan([card("a", 0, { tag_ids: ["draw"] })], groupDropId("main", "ramp"))).toMatchObject({ tag: "ramp", says: "Add tag Ramp" });
    expect(plan([card("a", 0)], groupDropId("maybe", "ramp"))).toMatchObject({ board: "maybe", tag: "ramp", says: "Move to Maybeboard, add tag Ramp" });
    expect(plan([card("a", 0, { tag_ids: ["ramp"] })], groupDropId("main", "ramp"))).toBeNull();
    expect(plan([card("a", 0, { tag_ids: ["ramp"] })], groupDropId("main", UNTAGGED))).toMatchObject({ tag: null, says: "Remove tags" });
  });

  it("leaves cards on their boards when a tag is all they were dropped on", () => {
    const cards = [card("a", 0), card("b", 0, { board: "side" })];
    const drop = plan(cards, groupDropId("main", "ramp"), { tagOnly: true });
    expect(drop.says).toBe("Add tag Ramp");
    expect(dropCards(cards, ["a", "b"], drop).cards.map((c) => `${c.board} ${c.tag_ids}`)).toEqual(["main ramp", "side ramp"]);
  });

  it("moves between boards by type, and says a type can't change", () => {
    const type = { groupMode: "type" as const };
    expect(plan([card("a", 0)], groupDropId("maybe", "Instant"), type)).toMatchObject({ board: "maybe", says: "Move to Maybeboard" });
    expect(plan([card("a", 0)], groupDropId("main", "Instant"), type)).toEqual({ blocked: "A card's type can't change" });
    expect(plan([card("a", 0)], boardDropId("main"), type)).toBeNull();
  });

  it("only offers a place between cards when they are in the player's own order", () => {
    const anchor = { id: "b", side: "before" as const };
    const type = { groupMode: "type" as const };
    expect(plan([card("a", 0)], groupDropId("main", "Creature"), type, anchor)).toMatchObject({ anchor, says: "Move here" });
    expect(plan([card("a", 0)], groupDropId("main", "Creature"), { ...type, ownOrder: false }, anchor)).toBeNull();
    expect(plan([card("a", 0)], boardDropId("main"), { groupMode: "grid" }, anchor)).toMatchObject({ anchor });
  });

  it("puts cards in a list", () => {
    const list = { groupMode: "none" as const };
    expect(plan([card("a", 0)], listColDropId("main", "col-2"), list)).toMatchObject({ column: { id: "col-2" }, says: "Put in Combo" });
    expect(plan([card("a", 0)], listColDropId("main", "col-default"), list)).toBeNull();
    expect(plan([card("a", 0)], "listcol-new:side", list)).toMatchObject({ column: "new", says: "Move to Sideboard, start a new list" });
  });
});

describe("dropping cards", () => {
  const deck = ["a", "b", "c", "d", "e"].map((id, i) => card(id, i));

  it("keeps several cards together, in the order they had", () => {
    expect(order(dropCards(deck, ["a", "c"], { board: "main", anchor: { id: "e", side: "before" } }).cards)).toBe("bdace");
    expect(order(dropCards(deck, ["d", "e"], { board: "main", anchor: { id: "a", side: "after" } }).cards)).toBe("adebc");
  });

  it("lands where the line was when the list reads backwards", () => {
    // On screen: e d c b a. Dropping a and b, as "b a", above e.
    const { cards } = dropCards(deck, ["b", "a"], { board: "main", anchor: { id: "e", side: "before" } }, true);
    expect(order(cards).split("").reverse().join("")).toBe("baedc");
  });

  it("joins the copy already on the other board and says which card that is", () => {
    const cards = [...deck, card("a2", 0, { oracle_id: "o-a", board: "maybe", tag_ids: ["draw"] })];
    const drop = dropCards(cards, ["a", "b"], { board: "maybe", tag: "ramp" });
    expect(drop.landed).toEqual(["a2", "b"]);
    expect(drop.cards.find((c) => c.id === "a2")).toMatchObject({ quantity: 2, tag_ids: ["draw", "ramp"] });
  });
});

describe("the order of columns", () => {
  it("moves a column to another one's place, either way", () => {
    expect(takePlace(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(takePlace(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(takePlace(["a", "b"], "a", "gone")).toEqual(["a", "b"]);
  });

  it("shows groups in the saved order, with new ones at the end", () => {
    expect(inOrder(["a", "b", "c"], ["c", "gone", "a"], (k) => k)).toEqual(["c", "a", "b"]);
    const cards = [card("a", 0), card("b", 1, { type_line: "Land" }), card("c", 2, { type_line: "Instant" })];
    expect(buildGroups(cards, "type", [], "default", "asc", ["Land", "Creature"]).map((g) => g.key)).toEqual(["Land", "Creature", "Instant"]);
  });

  it("takes back a step without losing a name given since", () => {
    const col = (id: string, name = id) => ({ id, name });
    const before = { columns: [col("1"), col("2")], placement: { a: "1", b: "2" } };
    const after = { columns: [col("2"), col("1"), col("3")], placement: { a: "3", b: "2" } };
    const now = { columns: [col("2", "Combo"), col("1"), col("3")], placement: { a: "3", b: "2", c: "1" } };
    expect(stepLayout(now, after, before)).toEqual({ columns: [col("1"), col("2", "Combo")], placement: { a: "1", b: "2", c: "1" } });
  });
});

describe("the gap under the pointer", () => {
  const box = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h });

  it("goes by the part of a stacked card that shows", () => {
    const stack = [box(0, 0, 100, 140), box(0, 25, 100, 140), box(0, 50, 100, 140)];
    expect([5, 20, 30, 45, 60, 180].map((y) => gapAt(stack, 50, y, false))).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it("reads a grid left to right, then down", () => {
    const grid = [box(0, 0, 50, 70), box(60, 0, 50, 70), box(0, 80, 50, 70)];
    expect(gapAt(grid, 10, 30, true)).toBe(0);
    expect(gapAt(grid, 40, 30, true)).toBe(1);
    expect(gapAt(grid, 105, 30, true)).toBe(2);
    expect(gapAt(grid, 45, 100, true)).toBe(3);
  });
});
