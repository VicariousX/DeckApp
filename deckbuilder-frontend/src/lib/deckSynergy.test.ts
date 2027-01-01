import { expect, it } from "vitest";
import { newColumn } from "./combos";
import { deckSynergy } from "./deckSynergy";
import type { CommunityMark } from "./synergy/engine";

const card = (name: string, type_line = "Sorcery") => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line });
const row = (name: string, count: number, type?: string) => Array.from({ length: count }, (_, i) => card(`${name}${i}`, type));
const marked = (cards: { oracle_id: string }[], mechanic: string, relation: "cause" | "benefit"): CommunityMark[] => cards.map((item) => ({ key: item.oracle_id, mechanic, relation }));

const makers = row("maker", 14);
const outlets = row("outlet", 8);
const loose = row("loose", 38);
const deck = [...makers, ...outlets, ...loose];
const marks = [...marked(makers, "creature-tokens", "cause"), ...marked(outlets, "aristocrats", "cause")];

it("counts the cards that have partners in what the deck is built around", () => {
  const found = deckSynergy([...deck, ...row("land", 30, "Basic Land — Swamp")], marks);
  expect(found).toMatchObject({ cards: 60, score: 37 });
  expect(found.themes[0]).toMatchObject({ id: "fodder", count: 22 });
  expect(found.themes[0].feeds).toHaveLength(14);
  expect(found.alone).toHaveLength(38);
  expect(found).toMatchObject({ connected: 22, verified: 0 });
});

it("gives nothing for a theme no commoner here than in any pile of cards", () => {
  const usual = [...marked(makers.slice(0, 9), "creature-tokens", "cause"), ...marked(outlets.slice(0, 1), "aristocrats", "cause")];
  expect(deckSynergy(deck, usual)).toMatchObject({ score: 0, themes: [] });
});

it("lists the most common theme first, and names the ones too small to count", () => {
  const elves = marked(loose.slice(0, 30), "landfall", "cause");
  const found = deckSynergy(deck, [...marks, ...elves, ...marked(loose.slice(30, 36), "landfall", "benefit"), ...marked(makers.slice(0, 3), "enchantress", "cause"), ...marked(outlets.slice(0, 1), "enchantress", "benefit")]);
  expect(found.themes.map((theme) => theme.count)).toEqual([...found.themes.map((theme) => theme.count)].sort((a, b) => b - a));
  expect(found.themes[0].id).toBe("landfall");
  expect(found.minor.map((theme) => theme.count)).toEqual(found.minor.map((theme) => theme.count).sort((a, b) => b - a));
  expect(found.minor.every((theme) => theme.strength < 0.3)).toBe(true);
});

it("moves little when one card leaves", () => {
  const whole = deckSynergy(deck, marks).score;
  for (const gone of [makers[0], outlets[0], loose[0]]) expect(Math.abs(deckSynergy(deck.filter((item) => item !== gone), marks).score - whole)).toBeLessThanOrEqual(3);
});

it("counts a link the person made, also between cards without marks", () => {
  const part = (cards: typeof loose) => ({ ...newColumn(), cards });
  const mine = [{ id: "a", name: "Wins", columns: [part([loose[0]]), part([loose[1]]), part([loose[2]])], updated_at: "" }];
  const found = deckSynergy(deck, [], mine);
  expect(found).toMatchObject({ score: 5, connected: 3, verified: 3 });
  expect(found.alone).not.toContain(loose[0]);
});

it("copes with an empty deck", () => expect(deckSynergy([], [])).toMatchObject({ score: 0, cards: 0 }));
