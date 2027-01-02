import { expect, it } from "vitest";
import type { ScryfallCard } from "../../types/scryfallCard";
import { inTheme } from "./themes";
import { reasonsOf } from "./reasons";

const card = (name: string, type_line: string, oracle_text: string) => ({ id: name, oracle_id: name.toLowerCase(), name, type_line, oracle_text, mana_cost: "", cmc: 3, keywords: [] }) as unknown as ScryfallCard;
const reasons = reasonsOf([
  card("Krenko", "Legendary Creature — Goblin Warrior", "Haste\n{T}: Create X 1/1 red Goblin creature tokens, where X is the number of Goblins you control."),
  card("Tremors", "Enchantment", "Whenever a creature you control enters, this enchantment deals 1 damage to each opponent. (It sees tokens.)"),
  card("Wilds", "Land", "{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle."),
  card("Paladin", "Creature — Human Knight", "Whenever an Equipment you control enters, you may draw a card."),
  card("Artist", "Creature — Vampire", "Whenever another creature you control dies, you gain 1 life."),
  card("Prospector", "Creature — Goblin", "Sacrifice a Goblin: Add {R}."),
  card("Generator", "Artifact", "Whenever a permanent you control enters, draw a card."),
  card("Ballista", "Artifact Creature — Construct", "Remove a +1/+1 counter from this creature: It deals 1 damage to any target."),
  card("Pridemate", "Creature — Cat Soldier", "Whenever you gain life, put a +1/+1 counter on this creature."),
  card("Blessing", "Instant", "Put a +1/+1 counter on target creature."),
  card("Foundry", "Artifact", "{T}: Create a token that's a copy of target creature."),
  card("Plain", "Creature — Bear", "Trample\nVigilance"),
]);

it("quotes the line a mark comes from, as it is printed", () => {
  expect(reasons.line("krenko", "etb", "cause", ["creature-tokens"])).toBe("{T}: Create X 1/1 red Goblin creature tokens, where X is the number of Goblins you control.");
  expect(reasons.line("tremors", "etb", "benefit", ["etb"])).toBe("Whenever a creature you control enters, this enchantment deals 1 damage to each opponent.");
});

it("goes by the theme when no rule knows the mark, and by the only line there is", () => {
  expect(reasons.line("krenko", "etb", "cause", [])).toContain("Create X");
  expect(reasons.line("wilds", "landfall", "cause", ["fetch"])).toContain("Search your library");
  expect(reasons.line("plain", "etb", "cause", ["creature-tokens"])).toBeNull();
  expect(reasons.line("not here", "etb", "cause", [])).toBeNull();
});

it("says what two cards have to do with each other, and whether it is about the theme", () => {
  expect(reasons.because("krenko", "tremors", "etb")).toEqual({ from: expect.stringContaining("Create X"), to: expect.stringContaining("creature you control enters"), fits: true });
  expect(reasons.because("krenko", "tremors", "lifegain")).toMatchObject({ fits: false });
  expect(reasons.because("plain", "tremors", "etb")).toBeNull();
});

it("denies only what both texts are clear about", () => {
  expect(reasons.denies("krenko", "paladin", "etb")).toBe(true);
  expect(reasons.denies("pridemate", "ballista", "plus1")).toBe(true);
  expect(reasons.denies("blessing", "ballista", "plus1")).toBe(false);
  expect(reasons.denies("krenko", "tremors", "etb")).toBe(false);
  expect(reasons.denies("prospector", "artist", "death")).toBe(false);
  // It waits for anything, or nobody knows what the copy is.
  expect(reasons.denies("krenko", "generator", "etb")).toBe(false);
  expect(reasons.denies("foundry", "paladin", "etb")).toBe(false);
  // A Bear is no Equipment.
  expect(reasons.denies("plain", "paladin", "etb")).toBe(true);
  expect(reasons.denies("plain", "tremors", "etb")).toBe(false);
});

it("knows a theme for one kind of creature by that kind", () => {
  expect(inTheme("elves", ["having", { subs: ["elf"] }])).toBe(true);
  expect(inTheme("elves", ["having", { subs: ["goblin"] }])).toBe(false);
});
