import { describe, expect, it } from "vitest";
import type { ScryfallCard } from "../types/scryfallCard";
import { artPrompt, describeCard } from "./artPrompt";

const card = (name: string, type_line: string, oracle_text = "") => ({ id: "1", name, type_line, oracle_text }) as ScryfallCard;

describe("describeCard", () => {
  it("says what the card is", () => {
    expect(describeCard(card("Llanowar Elves", "Creature — Elf Druid"))).toBe("Llanowar Elves, elf druid");
    expect(describeCard(card("Shivan Dragon", "Creature — Dragon", "Flying\n{R}: +1/+0"))).toBe("Shivan Dragon, dragon, in flight");
    expect(describeCard(card("Sol Ring", "Artifact"))).toBe("Sol Ring, a magical object");
    expect(describeCard(card("Shock", "Instant"))).toBe("Shock, a spell at the moment it is cast");
  });

  it("does not make a creature fly for mentioning it", () => {
    expect(describeCard(card("Giant Spider", "Creature — Spider", "Reach (This creature can block creatures with flying.)"))).toBe("Giant Spider, spider");
  });
});

describe("artPrompt", () => {
  it("joins the style, the subject and the view", () => {
    expect(artPrompt("An elf.", "low", { prefix: "Ink", suffix: "In {PALETTE}." }, "green")).toMatch(/^Ink\. An elf\. Worm's-eye view.*\. In green$/);
    expect(artPrompt("An elf", "", undefined, "green")).toMatch(/^An elf\. Painted fantasy.*no text/);
  });
});
