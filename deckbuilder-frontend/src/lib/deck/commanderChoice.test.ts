import { describe, expect, it } from "vitest";
import { couldBeCommander } from "./commanderChoice";

describe("couldBeCommander", () => {
  it("takes legendary creatures", () => {
    expect(couldBeCommander({ type_line: "Legendary Creature — Elf Warrior" })).toBe(true);
  });
  it("leaves out other cards, and those only legendary creatures on the back", () => {
    expect(couldBeCommander({ type_line: "Creature — Elf" })).toBe(false);
    expect(couldBeCommander({ type_line: "Legendary Artifact" })).toBe(false);
    expect(couldBeCommander({ type_line: "Enchantment // Legendary Creature — God" })).toBe(false);
    expect(couldBeCommander({})).toBe(false);
  });
});
