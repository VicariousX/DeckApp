import { expect, it } from "vitest";
import { newColumn, type ComboLock } from "../combos";
import type { ConfirmedCombo } from "../confirmed";
import { webGraph } from "./graph";
import { standingsOf, tagOfLink, tagOfOutcome } from "./standing";

const card = (name: string) => ({ id: name, oracle_id: name, scryfall_id: "", name, type_line: "Artifact" });
const combo = (id: string, ...parts: string[][]): ComboLock => ({ id, name: "Infinite mana", kind: "combo", updated_at: "", columns: parts.map((cards, i) => ({ ...newColumn(), id: `${id}${i}`, cards: cards.map(card) })) });
const listed = [{ id: "1", cards: ["basalt", "rings"] }] as ConfirmedCombo[];
const deck = ["basalt", "rings", "grim", "artifact"].map(card);
const own = combo("own", ["basalt"], ["rings"]);
const other = combo("other", ["grim"], ["artifact"]);
const swap = combo("swap", ["basalt", "grim"], ["rings"]);
const says = (item: ComboLock, sure = true, cards = deck) => tagOfLink(item, standingsOf([item], listed, cards, sure)).says;

it("calls a combo verified when it is listed, and potential only when the whole list was asked", () => {
  expect(says(own)).toBe("verified combo");
  expect(says(own, false)).toBe("verified combo");
  expect(says(other)).toBe("potential combo");
  expect(says(other, false)).toBe("combo");
  // The deck is a card short, so nobody was asked about it.
  expect(says(other, true, deck.slice(0, 3))).toBe("combo");
  expect(says(swap)).toBe("partly verified combo");
  expect(says(swap, true, deck.slice(0, 2))).toBe("verified combo");
});

it("keeps synergies apart from combos", () => {
  expect(says({ ...own, kind: "synergy" })).toBe("synergy");
  expect(says({ ...own, id: "suggest:etb", kind: "synergy" })).toBe("potential synergy");
});

it("counts the verified ones where combos share a result", () => {
  const tag = (combos: ComboLock[], ways?: number, sure = true) => tagOfOutcome(webGraph(combos, undefined, true).outcomes[0], standingsOf(combos, listed, deck, sure), ways).says;
  expect(tag([own, other])).toBe("2 combos, 1 verified");
  expect(tag([own, other], 2, false)).toBe("2 combos, 1 verified");
  expect(tag([swap], 2)).toBe("2 combos, 1 verified");
  expect(tag([other, combo("more", ["grim"], ["rings"])])).toBe("2 potential combos");
  expect(tag([own, combo("more", ["basalt"], ["rings", "artifact"])], 3)).toBe("3 combos, 2 verified");
});
