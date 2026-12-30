import { describe, expect, it } from "vitest";
import type { ScryfallCard } from "../types/scryfallCard";
import { fieldsFromCard, hasBackFace, namesFromList } from "./proxyCard";

const base = { id: "1", set: "isd", set_name: "Innistrad", rarity: "common", collector_number: "51" };

const delver = {
  ...base,
  name: "Delver of Secrets // Insectile Aberration",
  type_line: "Creature — Human Wizard // Creature — Human Insect",
  layout: "transform",
  card_faces: [
    { name: "Delver of Secrets", type_line: "Creature — Human Wizard", mana_cost: "{U}", oracle_text: "Look.", power: "1", toughness: "1", image_uris: { normal: "a" } },
    { name: "Insectile Aberration", type_line: "Creature — Human Insect", mana_cost: "", oracle_text: "Flying", power: "3", toughness: "2", image_uris: { normal: "b" } },
  ],
} as ScryfallCard;

const giant = {
  ...base,
  name: "Bonecrusher Giant // Stomp",
  type_line: "Creature — Giant // Instant — Adventure",
  mana_cost: "{2}{R} // {1}{R}",
  layout: "adventure",
  power: "4",
  toughness: "3",
  image_uris: { normal: "a" },
  card_faces: [
    { name: "Bonecrusher Giant", type_line: "Creature — Giant", mana_cost: "{2}{R}", oracle_text: "Two damage.", power: "4", toughness: "3" },
    { name: "Stomp", type_line: "Instant — Adventure", mana_cost: "{1}{R}", oracle_text: "Any target." },
  ],
} as ScryfallCard;

describe("fieldsFromCard", () => {
  it("reads each side of a two-sided card", () => {
    expect(hasBackFace(delver)).toBe(true);
    expect(fieldsFromCard(delver)).toMatchObject({ name: "Delver of Secrets", mana: "{U}", pt: "1/1", rules: "Look." });
    expect(fieldsFromCard(delver, "back")).toMatchObject({ name: "Insectile Aberration", mana: "", pt: "3/2", rules: "Flying" });
  });

  it("keeps both halves of a card printed on one side", () => {
    expect(hasBackFace(giant)).toBe(false);
    const fields = fieldsFromCard(giant);
    expect(fields).toMatchObject({ name: "Bonecrusher Giant", mana: "{2}{R}", pt: "4/3" });
    expect(fields.rules).toBe("Two damage.\n\nStomp {1}{R} (Instant — Adventure)\nAny target.");
  });
});

describe("namesFromList", () => {
  it("drops counts, set codes, comments and repeats", () => {
    expect(namesFromList("// Deck\n1 Sol Ring\n4x Lightning Bolt (LEA) 161\nSol Ring\n\n#x\nXenagos, the Reveler")).toEqual([
      "Sol Ring", "Lightning Bolt", "Xenagos, the Reveler",
    ]);
  });
});
