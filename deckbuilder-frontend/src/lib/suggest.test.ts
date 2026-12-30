import { describe, expect, it } from "vitest";
import { newColumn, type ComboLock } from "./combos";
import { suggestFor, type Settled } from "./suggest";
import type { CommunityMark } from "./synergy/engine";

/** Marks as they are on these cards: + causes it, - benefits from it. */
const DECK: Record<string, [string, string]> = {
  Krenko: ["Legendary Creature — Goblin Warrior", "+creature-tokens -goblins"],
  Pashalik: ["Legendary Creature — Goblin Warrior", "+creature-tokens +sacrifice -dies -goblins"],
  Tremors: ["Enchantment", "+burn -etb"],
  Altar: ["Artifact", "+sacrifice +aristocrats +ramp"],
  Skullclamp: ["Artifact — Equipment", "+equipment +draw -dies"],
  Bolt: ["Instant", "+burn"],
  Mountain: ["Basic Land — Mountain", "+ramp"],
};
const piece = (name: string) => ({ cmc: name.length, card: { id: name, oracle_id: name.toLowerCase(), scryfall_id: name, name, type_line: DECK[name][0] } });
const marks: CommunityMark[] = Object.entries(DECK).flatMap(([name, [, list]]) =>
  list.split(" ").map((mark) => ({ key: name.toLowerCase(), mechanic: mark.slice(1), relation: mark[0] === "+" ? "cause" as const : "benefit" as const }))
);
const find = (mine: ComboLock[] = [], settled: Settled = {}, names = Object.keys(DECK)) =>
  Object.fromEntries(suggestFor(names.map(piece), marks, mine, settled).map((item) => [item.id, item.combo.columns.map((part) => part.cards.map((card) => card.name).sort().join(" "))]));

describe("synergies suggested by card marks", () => {
  it("puts what causes something beside what benefits from it, also under related marks", () => {
    const found = find();
    expect(found.etb).toEqual(["Krenko Pashalik", "Tremors"]);
    expect(found.death).toEqual(["Altar", "Pashalik Skullclamp"]);
    expect(found.goblins).toEqual(["Krenko", "Pashalik"]);
    // Damage has causes only, so nothing gains from it.
    expect(Object.keys(found)).not.toContain("burn");
  });

  it("takes two cards that feed each other as a possible combo, first in the list", () => {
    const [first] = suggestFor(Object.keys(DECK).map(piece), marks);
    expect(first.combo).toMatchObject({ kind: "combo", name: "Possible combo" });
    expect(first.combo.columns.flatMap((part) => part.cards.map((card) => card.name)).sort()).toEqual(["Altar", "Pashalik"]);
    expect(first.why.altar).toBe("Creatures dying");
  });

  it("leaves out pairs that are already linked", () => {
    const link: ComboLock = {
      id: "x", name: "Pings", updated_at: "",
      columns: [["Krenko"], ["Tremors"]].map((names) => ({ ...newColumn(), cards: names.map((name) => piece(name).card) })),
    };
    expect(find([link]).etb).toEqual(["Pashalik", "Tremors"]);
  });

  it("brings a settled one back only for cards that were not in it", () => {
    const settled = { etb: ["krenko", "tremors"] };
    expect(find([], settled, ["Krenko", "Tremors", "Bolt"]).etb).toBeUndefined();
    expect(find([], settled).etb).toEqual(["Pashalik", "Tremors"]);
  });
});
