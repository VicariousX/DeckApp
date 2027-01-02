import { expect, it } from "vitest";
import type { ScryfallCard } from "../../types/scryfallCard";
import { inTheme } from "./themes";
import { reasonsOf } from "./reasons";

const card = (name: string, type_line: string, oracle_text: string) => ({ id: name, oracle_id: name.toLowerCase(), name, type_line, oracle_text, mana_cost: "", cmc: 3, keywords: [] }) as unknown as ScryfallCard;
const reasons = reasonsOf([
  card("Krenko", "Legendary Creature — Goblin Warrior", "Haste\n{T}: Create X 1/1 red Goblin creature tokens, where X is the number of Goblins you control."),
  card("Tremors", "Enchantment", "Whenever a creature you control enters, this enchantment deals 1 damage to each opponent. (It sees tokens.)"),
  card("Wilds", "Land", "{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle."),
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

it("knows a theme for one kind of creature by that kind", () => {
  expect(inTheme("elves", ["having", { subs: ["elf"] }])).toBe(true);
  expect(inTheme("elves", ["having", { subs: ["goblin"] }])).toBe(false);
});
