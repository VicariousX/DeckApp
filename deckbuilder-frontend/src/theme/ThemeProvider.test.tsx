import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { curatedWeights } from "./buttons";
import { DEFAULT_LOOK, type Look } from "./look";
import type { PaintPreset } from "./presets";
import { castSlots, litStage, ribbonOf } from "./cast";
import { autoSlots } from "./simple";
import { contrast } from "./contrast";
import { STAGES } from "./stages";
import { THEMES } from "./themes";

const world = vi.hoisted(() => ({
  user: { id: "me", email: "me@example.com" } as { id: string; email: string } | null,
  loading: false,
  studio: null as Record<string, unknown> | null,
  readFails: false,
  writeFails: false,
  writes: 0,
  unlocked: ["arcane", "ember", "tide"] as string[] | null,
}));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: world.user, loading: world.loading }) }));
vi.mock("./unlocks", () => ({ syncUnlockedThemes: async () => (world.user ? world.unlocked : ["arcane"]) }));
vi.mock("../services/userPrefs", () => ({
  readPref: async () =>
    world.readFails ? { ok: false, error: "offline" } : { ok: true, value: structuredClone(world.studio) },
  writePref: async (_user: string, _column: string, value: Record<string, unknown>) => {
    if (world.writeFails) return { error: "offline" };
    world.writes += 1;
    world.studio = structuredClone(value);
    return { error: null };
  },
}));

import { ThemeProvider, useTheme } from "./ThemeProvider";

let ui: ReturnType<typeof useTheme>;
function Probe() {
  ui = useTheme();
  return null;
}
const open = () => render(<ThemeProvider><Probe /></ThemeProvider>);

async function pass(ms: number) {
  for (let done = 0; done < ms; done += 100) await act(() => vi.advanceTimersByTimeAsync(100));
}

const preset = (id: string): PaintPreset => ({
  id,
  name: id,
  kind: "combined",
  theme: "arcane",
  mode: "standard",
  stage: 0,
  recipe: [],
  balanced: false,
  rotation: 0,
  peek: true,
  buttons: DEFAULT_LOOK.buttons,
});
const ids = (list: unknown) => (list as PaintPreset[]).map((item) => item.id);
const inBrowser = (look: Partial<Look>) => localStorage.setItem("deckapp-look", JSON.stringify(look));

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(world, {
    user: { id: "me", email: "me@example.com" },
    loading: false,
    studio: {},
    readFails: false,
    writeFails: false,
    writes: 0,
    unlocked: ["arcane", "ember", "tide"],
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a look on the account", () => {
  it("keeps saved presets when the load fails, and adds the new one later", async () => {
    world.studio = { presets: [preset("a"), preset("b")] };
    world.readFails = true;
    open();
    await pass(1_000);
    act(() => ui.savePreset("Offline", "combined"));
    await pass(1_000);
    expect(world.writes).toBe(0);
    expect(ui.saveError).toBe("offline");

    world.readFails = false;
    await pass(6_000);
    const saved = world.studio.presets as PaintPreset[];
    expect(saved.map((item) => item.name)).toEqual(["Offline", "a", "b"]);
    expect(ui.saveError).toBeNull();
  });

  it("follows the account on another device, including theme, light and mode", async () => {
    open();
    await pass(200);
    act(() => {
      ui.setTheme("ember");
      ui.setStage(3);
      ui.setMode("sky");
    });
    await pass(1_000);
    expect(world.studio).toMatchObject({ theme: "ember", stage: 3, mode: "sky" });

    localStorage.clear();
    const second = open();
    await pass(200);
    expect(ui).toMatchObject({ theme: "ember", stage: 3, mode: "sky" });
    second.unmount();
  });

  it("lets a switch turned off elsewhere stay off", async () => {
    inBrowser({ simple: true, labelMode: true, deckOverride: true });
    world.studio = { simple: false, labelMode: false, deckOverride: false };
    open();
    await pass(1_000);
    expect(ui).toMatchObject({ simple: false, labelMode: false, deckOverride: false });
    expect(world.writes).toBe(0);
  });

  it("keeps presets and settings another device saved in the meantime", async () => {
    world.studio = { presets: [preset("a"), preset("b")] };
    open();
    await pass(200);
    world.studio = { presets: [preset("phone"), preset("a"), preset("b")], stage: 4 };
    act(() => ui.removePreset("a"));
    await pass(1_000);
    expect(ids(world.studio!.presets)).toEqual(["phone", "b"]);
    expect(world.studio!.stage).toBe(4);
  });

  it("sends a change after a reload if it could not be saved before", async () => {
    world.writeFails = true;
    const first = open();
    await pass(200);
    act(() => ui.setStage(2));
    await pass(1_000);
    first.unmount();
    world.writeFails = false;
    world.studio = { stage: 1 };
    open();
    await pass(1_000);
    expect(ui.stage).toBe(2);
    expect(world.studio!.stage).toBe(2);
  });

  it("moves this browser's theme to an account that never stored one, but not a default", async () => {
    world.studio = { stage: 1 };
    const fresh = open();
    await pass(1_000);
    expect(world.studio).toEqual({ stage: 1 });
    fresh.unmount();

    localStorage.clear();
    localStorage.setItem("deckapp-theme", "tide");
    open();
    await pass(1_000);
    expect(world.studio).toMatchObject({ theme: "tide", stage: 1 });
  });
});

describe("the starting mode", () => {
  it("is Simple, with the name readable on the bar", async () => {
    open();
    await pass(1_000);
    expect(ui.simple).toBe(true);
    expect(ui.simpleSlots).toEqual(autoSlots(1));
    expect(document.documentElement.dataset.simple).toBe("on");
    expect(world.writes).toBe(0);
  });

  it("leaves Studio alone where it is saved, on the account or in the browser", async () => {
    world.studio = { simple: false };
    const signedIn = open();
    await pass(1_000);
    expect(ui.simple).toBe(false);
    signedIn.unmount();

    world.user = null;
    localStorage.clear();
    localStorage.setItem("deckapp-simple", "off");
    open();
    await pass(1_000);
    expect(ui.simple).toBe(false);
  });

  it("saves a switch to Studio", async () => {
    open();
    await pass(200);
    act(() => ui.setSimple(false));
    await pass(1_000);
    expect(world.studio).toMatchObject({ simple: false });
  });
});

describe("the theme on screen", () => {
  it("starts as the saved theme, before the account answers", () => {
    inBrowser({ theme: "ember" });
    world.loading = true;
    open();
    expect(document.documentElement.dataset.theme).toBe("ember");
  });

  it("stays when unlocks can't be read", async () => {
    inBrowser({ theme: "ember" });
    world.unlocked = null;
    open();
    await pass(1_000);
    expect(ui.theme).toBe("ember");
  });

  it("shows Arcane for a locked theme without forgetting the choice", async () => {
    inBrowser({ theme: "relic" });
    open();
    await pass(1_000);
    expect(ui.theme).toBe("arcane");
    expect(JSON.parse(localStorage.getItem("deckapp-look")!).theme).toBe("relic");
  });
});

describe("every theme at every light level", () => {
  const css = (name: string) => document.documentElement.style.getPropertyValue(name);

  it.each([true, false])("keeps accents, labels, lines and the name visible (Simple: %s)", async (simple) => {
    world.unlocked = THEMES.map((item) => item.id);
    open();
    await pass(200);
    act(() => ui.setSimple(simple));
    const faint: string[] = [];
    for (const theme of THEMES) {
      act(() => ui.setTheme(theme.id));
      STAGES.forEach((stage, index) => {
        act(() => ui.setStage(index));
        const bg = css("--color-bg");
        const check = (what: string, color: string, on: string, least: number) => {
          if (contrast(color, on) < least) faint.push(`${theme.id} ${stage.id} ${what}`);
        };
        check("text", css("--color-text-accent"), bg, 4.5);
        check("accent", css("--color-accent"), bg, 3);
        check("label", css("--color-on-accent"), css("--color-accent"), 4.5);
        check("line", css("--color-border-strong"), bg, 3);
        if (css("--fill-edge") !== "transparent") check("edge", css("--fill-edge"), bg, 3);
        if (!simple) return;
        for (const part of ["deck", "app"]) {
          check(`${part} on the bar`, css(`--role-${part}`), css("--role-bar"), 3);
          check(`${part} on the page`, css(`--page-${part}`), bg, 3);
        }
      });
    }
    expect(faint).toEqual([]);
  });
});

describe("telling themes apart", () => {
  it("gives every theme its own mix of bar, buttons, accents, page and line", () => {
    STAGES.forEach((_, index) => {
      const seen = new Map<string, string>();
      for (const theme of THEMES) {
        const page = litStage(index, "tan", theme.colors);
        const [, , bar, button, accent] = castSlots(theme.colors, litStage(index, "tan").bg);
        const colors = [bar, button, accent].map((slot) => theme.colors[slot as number]);
        const look = [...colors, page.bg, ribbonOf(theme.colors, bar)].join(" ");
        expect(seen.get(look), `${theme.id} looks like`).toBeUndefined();
        seen.set(look, theme.id);
        if (theme.colors.length > 1) {
          expect(colors[0], `${theme.id} bar and buttons`).not.toBe(colors[1]);
          expect(contrast(colors[1], page.bg), `${theme.id} button`).toBeGreaterThan(1.5);
        }
      }
    });
  });
});

describe("Studio and Simple together", () => {
  it("starts Studio's buttons from the Simple slots until they are edited", async () => {
    open();
    await pass(200);
    act(() => ui.setTheme("ember"));
    act(() => ui.setSimpleSlot(3, 0));
    expect(ui.buttons.primary.rest.fill).toBe("c1");

    const mine = structuredClone(ui.buttons);
    mine.primary.rest.shape = "pill";
    act(() => ui.setButtons(mine));
    act(() => ui.setSimpleSlot(3, 1));
    expect(ui.buttons).toEqual(mine);
  });

  it("saves a Simple look as a preset and leaves Studio alone when it is applied", async () => {
    open();
    await pass(200);
    act(() => ui.setTheme("ember"));
    act(() => ui.setSimpleDesign("still"));
    act(() => ui.setSimpleSlot(2, 0));
    act(() => ui.savePreset("Calm", "combined"));
    const slots = ui.simpleSlots;
    const id = ui.presets[0].id;
    act(() => ui.setSimple(false));
    act(() => ui.setTheme("tide"));
    act(() => ui.setSimpleDesign("blank"));
    act(() => ui.setAllWeight(33));
    const paints = ui.paints.map((paint) => paint.weight);
    act(() => ui.applyPreset(id));
    expect(ui).toMatchObject({ simple: true, theme: "ember", simpleDesign: "still", simpleSlots: slots });
    expect(ui.paints.map((paint) => paint.weight)).toEqual(paints);
    await pass(1_000);
    expect((world.studio!.presets as PaintPreset[])[0].simple).toEqual({ design: "still", slots, scope: "both" });
  });

  it("returns to Studio for a preset saved there", async () => {
    world.studio = { presets: [preset("a")] };
    open();
    await pass(1_000);
    expect(ui.simple).toBe(true);
    act(() => ui.applyPreset("a"));
    expect(ui.simple).toBe(false);
  });
});

describe("picking a theme", () => {
  it("keeps buttons that were customised", async () => {
    open();
    await pass(200);
    const mine = structuredClone(ui.buttons);
    mine.primary.rest.shape = "pill";
    act(() => ui.setButtons(mine));
    act(() => ui.setTheme("ember"));
    expect(ui.theme).toBe("ember");
    expect(ui.buttons.primary.rest.shape).toBe("pill");
  });

  it("reads the old starting slots as untouched", async () => {
    inBrowser({ simpleSlots: autoSlots(5) });
    open();
    await pass(200);
    expect(ui.simpleSlots).toEqual(autoSlots(1));
    act(() => ui.setSimpleSlot(4, "active"));
    expect(ui.simpleSlots).toEqual(["standard", "standard", 0, 0, "active"]);
  });

  it("spreads an open deck's colors over untouched slots", async () => {
    open();
    await pass(200);
    act(() => {
      ui.setDeckOverride(true);
      ui.setDeckColors(["#f4efe2", "#0e68ab", "#1f7a45"]);
    });
    // Bant's parts: a blue bar, green buttons and white accents.
    expect(ui.simpleSlots).toEqual(["standard", 0, 1, 2, 0]);
  });

  it("refits buttons that were not", async () => {
    open();
    await pass(200);
    act(() => ui.setTheme("ember"));
    expect(ui.buttons).toEqual(curatedWeights(["standard", 1, 0, 1, 1]));
    act(() => ui.setTheme("tide"));
    act(() => ui.setTheme("arcane"));
    expect(ui.buttons).toEqual(curatedWeights(autoSlots(1)));
  });
});
