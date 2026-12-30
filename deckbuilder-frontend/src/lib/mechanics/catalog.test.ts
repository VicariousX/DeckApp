import { afterEach, describe, expect, it } from "vitest";
import { MECHANICS, MECHANIC_FAMILIES, allMechanics, applyCatalog, mechanicById, usedFamilies, type MechanicDef } from "./catalog";
import { CATEGORIES } from "../search/categories";
import { planSearch } from "./search";
import { themeName, themeNamed, mechanicPlan } from "../comboPlan";
import { deckSynergy } from "../deckSynergy";
import { THEMES, suggestFor } from "../suggest";
import type { CommunityMark } from "../synergy/engine";

const gnomes: MechanicDef = { id: "gadgets", name: "Gadgets", family: "toys", hint: "Gadgets", fedBy: ["treasure"], cardType: "Vehicle" };
const card = (name: string, type_line: string) => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line });
const mark = (key: string, mechanic: string, relation: "cause" | "benefit"): CommunityMark => ({ key, mechanic, relation });

afterEach(() => applyCatalog([], []));

describe("a catalog changed while the app runs", () => {
  it("offers a new mark everywhere the built-in ones are", () => {
    applyCatalog([{ id: "toys", label: "Toys" }], [gnomes]);
    expect(MECHANICS).toContainEqual(gnomes);
    expect(usedFamilies()).toContainEqual({ id: "toys", label: "Toys" });
    expect(planSearch("mech:gadgets").kind).toBe("collect");
    const options = CATEGORIES.find((item) => item.id === "mechanic")!.fields[0].options;
    expect(options).toContainEqual({ value: "gadgets", label: "Gadgets" });
    expect(themeNamed("gadgets")).toBe("gadgets");
  });

  it("puts a new mark in synergies with the cards and marks that set it off", () => {
    const cards = [card("payoff", "Creature"), card("cart", "Artifact — Vehicle"), card("maker", "Sorcery"), card("other", "Sorcery")];
    const marks = [mark("payoff", "gadgets", "benefit"), mark("maker", "treasure", "cause")];
    applyCatalog([{ id: "toys", label: "Toys" }], [gnomes]);
    const plan = mechanicPlan(cards, marks, "gadgets");
    expect(plan.gains.map((item) => item.name)).toEqual(["payoff"]);
    expect(plan.feeds.map((item) => item.name)).toEqual(["cart", "maker"]);
    expect(suggestFor(cards.map((item) => ({ card: item, cmc: 1 })), marks).map((item) => item.id)).toContain("gadgets");
  });

  it("adds to a theme that has its own list instead of replacing it", () => {
    const before = THEMES.find((theme) => theme.id === "etb")!.feeds;
    applyCatalog([], [{ ...mechanicById("etb")!, fedBy: ["treasure"] }]);
    expect(THEMES.find((theme) => theme.id === "etb")!.feeds).toEqual([...before, "treasure"]);
  });

  it("keeps the name of a mark taken off the list, and stops offering it", () => {
    applyCatalog([], [{ ...mechanicById("tax")!, retired: true }]);
    expect(MECHANICS.some((item) => item.id === "tax")).toBe(false);
    expect(allMechanics().some((item) => item.id === "tax")).toBe(true);
    expect(mechanicById("tax")?.name).toBe("Taxes");
    expect(THEMES.some((theme) => theme.id === "tax")).toBe(false);
    expect(themeName("tax")).toBe("Taxes");
    expect(themeNamed("taxes")).toBeUndefined();
  });

  it("goes by the type a tribe had before it was renamed", () => {
    applyCatalog([], [{ ...mechanicById("goblins")!, name: "Goblin decks" }]);
    expect(THEMES.find((theme) => theme.id === "goblins")).toMatchObject({ name: "Goblin decks", type: "Goblin" });
  });

  it("goes back to the built-in lists", () => {
    const count = MECHANICS.length;
    applyCatalog([{ id: "toys", label: "Toys" }], [gnomes]);
    applyCatalog([], []);
    expect(MECHANICS).toHaveLength(count);
    expect(MECHANIC_FAMILIES.some((item) => item.id === "toys")).toBe(false);
  });
});

describe("Artifact ETB", () => {
  const relics = Array.from({ length: 15 }, (_, i) => card(`relic${i}`, "Artifact"));
  const rest = Array.from({ length: 45 }, (_, i) => card(`rest${i}`, "Sorcery"));

  it("pairs payoffs with artifacts and with what makes artifact tokens", () => {
    const cards = [...relics.slice(0, 2), ...rest.slice(0, 3)];
    const plan = mechanicPlan(cards, [mark("rest0", "artifact-etb", "benefit"), mark("rest1", "treasure", "cause")], "artifact-etb");
    expect(plan.feeds.map((item) => item.name).sort()).toEqual(["relic0", "relic1", "rest1"]);
  });

  it("does not make a plan of one payoff beside the artifacts any deck has", () => {
    const strength = deckSynergy([...relics, ...rest], [mark("rest0", "artifact-etb", "benefit")]);
    expect(strength.themes.map((theme) => theme.id)).not.toContain("artifact-etb");
  });
});
