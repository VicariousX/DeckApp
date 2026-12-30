import { describe, expect, it } from "vitest";
import { CARD_H, CARD_W } from "./overlayTemplates";
import { isStarter, starterTemplates, withStarters } from "./starterTemplates";

describe("starter templates", () => {
  const all = starterTemplates();

  it("have their own ids and names, and parts inside the card", () => {
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    expect(new Set(all.map((t) => t.name)).size).toBe(all.length);
    for (const t of all) {
      expect(new Set(t.elements.map((el) => el.id)).size).toBe(t.elements.length);
      for (const el of t.elements) {
        expect(el.x).toBeGreaterThanOrEqual(0);
        expect(el.y).toBeGreaterThanOrEqual(0);
        expect(el.x + el.width).toBeLessThanOrEqual(CARD_W);
        expect(el.y + el.height).toBeLessThanOrEqual(CARD_H);
      }
    }
  });

  it("follow your own templates, and give way to your saved version", () => {
    const mine = { ...all[0], id: "mine", name: "Mine" };
    const changed = { ...all[1], name: "Changed" };
    const list = withStarters([mine, changed]);
    expect(list[0]).toBe(mine);
    expect(list.filter((t) => t.id === changed.id)).toEqual([changed]);
    expect(list).toHaveLength(all.length + 1);
  });

  it("are told apart from your own", () => {
    expect(isStarter(all[0].id)).toBe(true);
    expect(isStarter("mine")).toBe(false);
  });
});
