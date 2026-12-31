import { describe, expect, it } from "vitest";
import { newColumn, type ComboLock } from "./combos";
import { foundIn, isFound, verdictOn, type ConfirmedCombo } from "./confirmed";

const card = (name: string) => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "" });
const about = (id: string, ...cards: string[]): ConfirmedCombo => ({ id, cards, makes: ["Infinite mana"], outcome: "repeat", steps: "", before: "", mana: "", also: [], url: "" });
const combo = (kind: "combo" | "synergy", ...parts: string[][]): ComboLock => ({ id: "own", name: "Own", kind, updated_at: "", columns: parts.map((names) => ({ ...newColumn(), cards: names.map(card) })) });

describe("combos confirmed for a deck", () => {
  it("shows none with a card the deck lacks, whatever the server says", () => {
    const found = foundIn([about("has", "druid", "vizier"), about("short", "druid", "ballista")], [card("druid"), card("vizier")], []);
    expect(found.map((item) => item.about.id)).toEqual(["has"]);
    expect(found[0].combo).toMatchObject({ kind: "combo", outcome: "repeat", name: "Infinite mana" });
    expect(isFound(found[0].combo.id)).toBe(true);
  });

  it("leaves out one the person made, but not one they only have as a synergy", () => {
    const list = [about("has", "druid", "vizier")];
    const deck = [card("druid"), card("vizier")];
    expect(foundIn(list, deck, [combo("combo", ["druid"], ["vizier", "other"])])).toEqual([]);
    expect(foundIn(list, deck, [combo("synergy", ["druid"], ["vizier"])])).toHaveLength(1);
  });
});

describe("what the list says about someone's combo", () => {
  it("counts the ways that are listed, and names cards the listed one does without", () => {
    const list = [about("x", "druid", "vizier")];
    expect(verdictOn(combo("combo", ["druid"], ["vizier", "other"]), list)).toMatchObject({ listed: 1, ways: 2, spare: [] });
    expect(verdictOn(combo("combo", ["druid"], ["vizier"], ["outlet"]), list).spare.map((item) => item.name)).toEqual(["outlet"]);
    expect(verdictOn(combo("combo", ["druid"], ["other"]), list)).toMatchObject({ listed: 0, about: undefined });
  });
});
