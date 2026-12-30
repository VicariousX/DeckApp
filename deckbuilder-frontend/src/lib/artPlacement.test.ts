import { describe, expect, it } from "vitest";
import { artBox, hasEmptyEdges, roomForWords } from "./artPlacement";
import { CARD_H, CARD_W } from "./overlayTemplates";

const still = { offset: { x: 0, y: 0 }, scale: 1 };

describe("art placement", () => {
  it("covers the card until the art is shrunk or moved away", () => {
    const art = { width: 832, height: 1168 };
    expect(hasEmptyEdges(artBox(art, still))).toBe(false);
    expect(hasEmptyEdges(artBox(art, { ...still, scale: 0.8 }))).toBe(true);
    expect(hasEmptyEdges(artBox(art, { offset: { x: 0, y: -80 }, scale: 1 }))).toBe(true);
  });

  it("puts a whole picture of any shape in the top two thirds", () => {
    for (const art of [{ width: 832, height: 1168 }, { width: 1600, height: 900 }, { width: 500, height: 1500 }]) {
      const box = artBox(art, roomForWords(art));
      expect(box.y).toBeCloseTo(0);
      expect(box.h).toBeCloseTo(CARD_H * 0.68);
      expect(box.x + box.w / 2).toBeCloseTo(CARD_W / 2);
    }
  });
});
