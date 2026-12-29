import { afterEach, describe, expect, it, vi } from "vitest";
import { loadProxyDesign, type ProxySetCard } from "../services/proxySetService";
import { newElement } from "./overlayTemplates";
import { backingOf, withBacking, withoutReminders } from "./proxyDesign";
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
    const paint = { ...withBacking(bare, "paint"), highlightColor: "#223344" };
    expect(backingOf(paint)).toBe("paint");
    const panel = withBacking(paint, "panel");
    expect(backingOf(panel)).toBe("panel");
    expect(panel.background).toBe("#223344");
    expect(panel.highlightColor).toBe("");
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
