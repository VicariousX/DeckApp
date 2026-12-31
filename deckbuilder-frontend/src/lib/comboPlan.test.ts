import { expect, it } from "vitest";
import { comboPlan, combosIn, marksOn, mechanicPlan, themeNamed } from "./comboPlan";
import { newColumn, readComboList, type ComboLock } from "./combos";
import { deckSynergy } from "./deckSynergy";
import type { CommunityMark } from "./synergy/engine";

const card = (name: string, type_line = "Creature") => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line });
const DECK: Record<string, string> = {
  mikaeus: "", ballista: "-plus1", tutor: "+tutor", scales: "+plus1", hydra: "+plus1", tremors: "-etb", bolt: "+burn", sol: "+rocks", maker: "+creature-tokens", rock: "",
};
const cards = [...Object.keys(DECK).map((name) => card(name)), card("swamp", "Basic Land — Swamp")];
const marks: CommunityMark[] = Object.entries(DECK).flatMap(([name, list]) =>
  list.split(" ").filter(Boolean).map((mark) => ({ key: name, mechanic: mark.slice(1), relation: mark[0] === "+" ? "cause" as const : "benefit" as const }))
);
const combo = (more: Partial<ComboLock> = {}): ComboLock => ({
  id: "c", name: "Infinite damage", kind: "combo", updated_at: "",
  columns: [{ ...newColumn(), cards: [card("mikaeus")] }, { ...newColumn(), cards: [card("ballista"), card("absent")] }], ...more,
});
const names = (list: { name: string }[]) => list.map((item) => item.name);

it("counts pieces, tutors and what feeds the pieces, by the marks on its cards", () => {
  const plan = comboPlan(cards, marks, combo());
  expect(names(plan.pieces)).toEqual(["mikaeus", "ballista"]);
  expect(names(plan.finds)).toEqual(["tutor"]);
  expect(names(plan.feeds)).toEqual(["scales", "hydra"]);
  expect(plan).toMatchObject({ ready: true, cards: 10, helping: 5, share: 50, guess: { gains: ["plus1"] } });
});

it("leaves out a tutor that looks for a type none of the pieces have", () => {
  const more = [...marks, { key: "tutor", mechanic: "goblins", relation: "benefit" as const }];
  expect(comboPlan(cards, more, combo()).finds).toEqual([]);
  const goblin = combo({ columns: [{ ...newColumn(), cards: [card("mikaeus")] }, { ...newColumn(), cards: [card("ballista")] }] });
  const typed = cards.map((item) => (item.name === "ballista" ? card("ballista", "Creature — Goblin") : item));
  expect(names(comboPlan(typed, more, goblin).finds)).toEqual(["tutor"]);
  for (const mechanic of ["ramp", "mana-fixing"]) expect(comboPlan(cards, [...marks, { key: "tutor", mechanic, relation: "cause" as const }], combo()).finds).toEqual([]);
});

it("goes by what the person says it feeds and gains from instead", () => {
  const plan = comboPlan(cards, marks, combo({ gains: ["rocks"], feeds: ["etb"] }));
  expect(names(plan.feeds)).toEqual(["sol"]);
  expect(names(plan.payoffs)).toEqual(["tremors"]);
  // A payoff doesn't make it happen.
  expect(plan.helping).toBe(4);
  expect(comboPlan(cards, marks, combo({ gains: [] })).feeds).toEqual([]);
});

it("reads a combo's marks the way a card's are read, and the first ones that were saved as themes", () => {
  // A combo that causes tokens pays off cards that benefit from things entering.
  expect(names(comboPlan(cards, marks, combo({ gains: [], feeds: ["creature-tokens"] })).payoffs)).toEqual(["tremors"]);
  expect(marksOn({ gains: ["fodder", "goblins", "nonsense"], feeds: ["death", "etb"] })).toEqual({ gains: ["creature-tokens", "goblins"], feeds: ["sacrifice", "etb"] });
  expect(marksOn({})).toEqual({ gains: undefined, feeds: undefined });
});

it("lists the person's combos in the themes they are marked for, when the deck has most of one", () => {
  const said = combo({ feeds: ["landfall"], gains: ["plus1"] });
  expect(combosIn("landfall", [said, combo({ id: "plain" })], cards)).toMatchObject({ feeds: [{ combo: { id: "c" }, missing: 0 }], gains: [] });
  expect(combosIn("plus1", [said], cards).gains).toHaveLength(1);
  expect(combosIn("etb", [said], cards)).toEqual({ feeds: [], gains: [] });
  expect(combosIn("landfall", [said], cards.filter((item) => item.name !== "ballista")).feeds).toEqual([]);
});

it("counts cards the person linked to a piece, and says when a part is missing", () => {
  const link: ComboLock = { ...combo(), id: "l", columns: [{ ...newColumn(), cards: [card("rock")] }, { ...newColumn(), cards: [card("mikaeus")] }] };
  expect(names(comboPlan(cards, marks, combo(), [link, combo()]).linked)).toEqual(["rock"]);
  expect(comboPlan(cards.filter((item) => item.name !== "ballista"), marks, combo()).ready).toBe(false);
});

it("measures a deck built around a mechanic by what feeds it and what gains from it", () => {
  const plan = mechanicPlan(cards, marks, "plus1");
  expect([names(plan.feeds), names(plan.gains)]).toEqual([["scales", "hydra"], ["ballista"]]);
  expect(plan).toMatchObject({ helping: 3, cards: 10, share: 30 });
});

it("lets marks on a combo raise the synergy score, only when the deck has the combo", () => {
  const plain = deckSynergy(cards, marks, [combo()]).score;
  const said = combo({ gains: ["rocks"], feeds: ["etb"] });
  expect(deckSynergy(cards, marks, [said]).score).toBeGreaterThan(plain);
  const without = cards.filter((item) => item.name !== "ballista");
  expect(deckSynergy(without, marks, [said]).score).toBe(deckSynergy(without, marks, [combo()]).score);
});

it("keeps the marks when combos are saved and read again, and finds a mechanic by name", () => {
  const said = combo({ gains: ["rocks"] });
  expect(readComboList(JSON.parse(JSON.stringify([said])))).toMatchObject([{ gains: ["rocks"] }]);
  expect(themeNamed("no such thing", true)).toBeUndefined();
  expect(themeNamed("mana ro", true)).toBe("rocks");
  // Never suggested, but people can say it.
  expect(themeNamed("untap", true)).toBe("tap-untap");
  expect(themeNamed("proliferate")).toBe("proliferate");
});
