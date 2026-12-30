import { afterEach, describe, expect, it, vi } from "vitest";
import { loadProxyDesign, type ProxySetCard } from "../services/proxySetService";
import { newElement } from "./overlayTemplates";
import { backingForAll, backingOf, textColorForAll, withBacking, withoutReminders } from "./proxyDesign";
import { joined, strokeRows } from "./textBacking";
import { readFileName } from "./proxyImages";

describe("withoutReminders", () => {
  it("drops reminder sentences and keeps the rest", () => {
    expect(withoutReminders("Lifelink (Damage dealt by this creature also causes you to gain that much life.)\nFlying")).toBe("Lifelink\nFlying");
    expect(withoutReminders("({T}: Add {G}.)")).toBe("");
    expect(withoutReminders("Two damage.\n\nStomp {1}{R} (Instant — Adventure)\nAny target.")).toBe("Two damage.\n\nStomp {1}{R} (Instant — Adventure)\nAny target.");
  });
});

describe("withBacking", () => {
  it("swaps what is behind a part and keeps its color", () => {
    const bare = withBacking(newElement("rules"), "none");
    expect(backingOf(bare)).toBe("none");
    const paint = { ...withBacking(bare, "stroke"), highlightColor: "#223344" };
    expect(backingOf(paint)).toBe("stroke");
    const panel = withBacking(paint, "panel");
    expect(backingOf(panel)).toBe("panel");
    expect(panel.background).toBe("#223344");
    expect(panel.highlightColor).toBe("");
  });
});

describe("backingForAll", () => {
  const name = { ...withBacking(newElement("name"), "ink"), highlightColor: "#223344", highlightOpacity: 0.6 };
  const rules = { ...newElement("rules"), highlightOffsetY: 58, highlightScaleY: 2.15, x: 12, fontSize: 31 };
  const mana = newElement("mana");

  it("shares the style and color, and leaves the rest of each part alone", () => {
    const [, r, m] = backingForAll([name, rules, mana], name);
    expect(r).toMatchObject({ highlightStyle: "ink", highlightColor: "#223344", highlightOpacity: 0.6, x: 12, fontSize: 31, highlightOffsetY: 0, highlightScaleY: 1, highlightMode: "block" });
    expect(m).toBe(mana);
  });

  it("shares panels and none too", () => {
    const panel = { ...withBacking(name, "panel"), background: "#445566", cornerRadius: 20, borderWidth: 3 };
    expect(backingForAll([panel, name, rules], panel)[2]).toMatchObject({ background: "#445566", cornerRadius: 20, borderWidth: 3 });
    expect(backingForAll([withBacking(rules, "none"), name], withBacking(rules, "none")).map(backingOf)).toEqual(["none", "none"]);
  });
});

describe("textColorForAll", () => {
  it("shares color and outline, not size or font", () => {
    const from = { ...newElement("name"), color: "#22180c", textOutlineWidth: 0, fontSize: 50, fontFamily: "Georgia, serif" };
    const [, rules, mana] = textColorForAll([from, newElement("rules"), newElement("mana")], from);
    expect(rules).toMatchObject({ color: "#22180c", textOutlineWidth: 0, fontSize: 24, fontFamily: "serif" });
    expect(mana.color).toBe("#ffffff");
  });
});

describe("strokeRows", () => {
  it("covers a tall block with overlapping strokes", () => {
    const rows = strokeRows({ x: 0, y: 100, w: 600, h: 200 }, 40);
    expect(rows.length).toBe(4);
    expect(rows[0].y).toBe(100);
    expect(rows[3].y + rows[3].h).toBeCloseTo(300);
    rows.slice(1).forEach((r, i) => expect(r.y).toBeLessThan(rows[i].y + rows[i].h));
    expect(strokeRows({ x: 0, y: 0, w: 300, h: 50 }, 40)).toHaveLength(1);
  });
});

describe("joined", () => {
  it("shares a band between parts that are close, and not with the far one", () => {
    const name = { y: 50, h: 60 }, type = { y: 700, h: 50 }, rules = { y: 753, h: 238 }, pt = { y: 966, h: 50 };
    expect(joined([rules, name, pt, type], 110)).toEqual([[name], [type, rules, pt]]);
  });
});

describe("readFileName", () => {
  it("finds the card and side in a file name", () => {
    expect(readFileName("Force_of_Will.png")).toEqual({ name: "Force of Will", side: "front" });
    expect(readFileName("Bloom Tender (1).jpeg")).toEqual({ name: "Bloom Tender", side: "front" });
    expect(readFileName("Delver of Secrets - back.png")).toEqual({ name: "Delver of Secrets", side: "back" });
    expect(readFileName("Back to Basics.png")).toEqual({ name: "Back to Basics", side: "front" });
  });
});

describe("loadProxyDesign", () => {
  const card: ProxySetCard = { id: "1", set_id: "s", oracle_id: "abc", name: "A", image_url: "front-2", back_image_url: null };
  afterEach(() => vi.unstubAllGlobals());

  it("ignores a design made for an image that has since been replaced", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ front: { image_url: "front-1" } }));
    expect((await loadProxyDesign(card)).front).toBeUndefined();
    vi.stubGlobal("fetch", async () => Response.json({ front: { image_url: "front-2" } }));
    expect((await loadProxyDesign(card)).front).toBeDefined();
  });

  it("treats a missing design as empty, and a failed load as an error", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await loadProxyDesign(card)).toEqual({});
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
    await expect(loadProxyDesign(card)).rejects.toThrow();
  });
});
