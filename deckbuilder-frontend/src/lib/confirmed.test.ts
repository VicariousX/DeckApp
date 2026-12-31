import { describe, expect, it } from "vitest";
import { newColumn, type ComboLock } from "./combos";
import { editWording, foundIn, gapsIn, isFound, keepWording, missingPayoffs, takePayoffs, takeWording, verdictOn, type ConfirmedCombo } from "./confirmed";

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

describe("the two ways to explain a combo", () => {
  const listed = { ...about("x", "druid", "vizier"), before: "Druid is untapped.", steps: "Tap Druid.\nUntap Druid.\nRepeat.", url: "u" };
  const mine = (steps: string) => ({ ...combo("combo", ["druid"], ["vizier"]), steps });

  it("says what the person's leaves out, and nothing when it covers the same", () => {
    expect(gapsIn(mine("Tap Druid for mana"), listed)).toEqual(["what vizier does", "what you need before you start", "what repeats"]);
    expect(gapsIn(mine("Start with Druid untapped. Vizier stops the counter, so untap it and repeat"), listed)).toEqual([]);
    const noted = mine("Tap Druid, then again. You need no mana first");
    noted.columns[1].note = "Stops the counter";
    expect(gapsIn(noted, listed)).toEqual([]);
  });

  it("takes the listed wording with its credit, and gives the person's back", () => {
    const taken = takeWording(mine("My words"), listed);
    expect(taken).toMatchObject({ steps: "Before you start: Druid is untapped.\n1. Tap Druid.\n2. Untap Druid.\n3. Repeat.", stepsFrom: { id: "x", url: "u" }, stepsBefore: "My words" });
    const back = keepWording(taken, listed);
    expect(back).toMatchObject({ steps: "My words", stepsKept: "x" });
    expect(back).not.toHaveProperty("stepsFrom");
    expect(back).not.toHaveProperty("stepsBefore");
  });
});

describe("everything a combo gives", () => {
  const listed = { ...about("x", "blood", "bond"), makes: ["Infinite lifegain triggers", "Infinite lifeloss", "Infinite lifegain"] };

  it("keeps every payoff of a confirmed combo", () => {
    expect(foundIn([listed], [card("blood"), card("bond")], [])[0].combo).toMatchObject({ name: "Infinite lifeloss", payoffs: ["Infinite lifegain"] });
  });

  it("offers only what the person hasn't said, and leaves their own alone", () => {
    const mine = { ...combo("combo", ["blood"], ["bond"]), name: "Infinite life loss", payoffs: ["Everyone cries"] };
    expect(missingPayoffs(mine, listed)).toEqual(["Infinite lifegain"]);
    const taken = takePayoffs(mine, listed);
    expect(taken).toMatchObject({ name: "Infinite life loss", payoffs: ["Everyone cries", "Infinite lifegain"] });
    expect(missingPayoffs(taken, listed)).toEqual([]);
  });

  it("keeps the credit on listed wording the person changed, until none is left", () => {
    const taken = takeWording({ ...combo("combo", ["blood"], ["bond"]), steps: "Mine" }, { ...listed, steps: "Gain life.", url: "u" });
    expect(editWording(taken, "Gain some life.")).toMatchObject({ steps: "Gain some life.", stepsFrom: { url: "u", edited: true } });
    expect(editWording(taken, "")).not.toHaveProperty("stepsFrom");
  });
});
