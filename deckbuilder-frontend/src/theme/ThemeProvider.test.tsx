import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { BUTTON_TYPES, buttonColors, HOVERS, looksOf, SITE_STYLES, styleById } from "./buttons";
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
  scene: DEFAULT_LOOK.scene,
  recipe: [],
  buttons: { primary: { rest: { shape: "sharp" } } },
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
    act(() => ui.savePreset("Offline"));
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
      ui.setBackground("map");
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
    inBrowser({ labelMode: true, deckOverride: true });
    world.studio = { labelMode: false, deckOverride: false };
    open();
    await pass(1_000);
    expect(ui).toMatchObject({ labelMode: false, deckOverride: false });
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

describe("a look from when there were two modes", () => {
  const glass = { style: "glass" as const, strength: 80, size: 100, seed: 4 };
  const pill = { primary: { rest: { shape: "pill", effect: "none" }, hover: { effect: "glow" } }, support: { rest: { shape: "pill", fill: "none" } } };
  const load = async (saved: Record<string, unknown>) => {
    world.studio = saved;
    open();
    await pass(1_000);
    expect(world.writes).toBe(0);
  };

  it("starts with the soft glow and a readable name, and saves nothing", async () => {
    await load({});
    expect(ui).toMatchObject({ backdrop: "scene", scene: DEFAULT_LOOK.scene, style: "soft", corners: "soft", buttonTypes: DEFAULT_LOOK.buttonTypes, simpleSlots: autoSlots(1) });
  });

  it("keeps Studio's picture, buttons and Image-Map", async () => {
    await load({ simple: false, simpleDesign: "blank", scene: glass, buttons: pill, mode: "sky" });
    expect(ui).toMatchObject({ backdrop: "scene", scene: glass, corners: "round", mode: "sky" });
  });

  it("keeps what Simple showed, not the Studio settings behind it", async () => {
    await load({ simple: true, simpleDesign: "blank", scene: glass, buttons: pill, mode: "sky" });
    expect(ui).toMatchObject({ backdrop: "plain", corners: "soft", buttonTypes: DEFAULT_LOOK.buttonTypes, mode: "standard" });
  });

  it("moves buttons from the old editor to the closest of the new choices", async () => {
    const edited = {
      primary: { rest: { shape: "sharp", effect: "none", alive: "drift", fill: "c1" }, hover: { effect: "raised" } },
      support: { rest: { shape: "sharp", effect: "none", fill: "c2" }, hover: { effect: "glow" } },
    };
    await load({ style: "glow", ownButtons: true, buttons: edited });
    expect(ui).toMatchObject({
      style: "glow",
      corners: "square",
      buttonTypes: { main: { look: "moving", hover: "lift" }, action: { look: "tint", hover: "glow" }, icon: { look: "tint" } },
    });
  });

  it("gives a style picked earlier the buttons that go with it now", async () => {
    await load({ style: "sharp", corners: "square" });
    expect(ui).toMatchObject({ corners: "square", buttonTypes: styleById("sharp").buttons });
  });

  it("holds on to a background picked since, on an account that still has the old settings", async () => {
    world.studio = { simple: true, simpleDesign: "still", mode: "sky" };
    const first = open();
    await pass(1_000);
    act(() => ui.setBackground("glass"));
    await pass(1_000);
    first.unmount();
    localStorage.clear();
    open();
    await pass(1_000);
    expect(ui).toMatchObject({ backdrop: "scene", scene: { style: "glass" }, mode: "standard" });
  });
});

describe("the style of the whole site", () => {
  it("is on the page, and reads the button look an account chose before styles covered the whole site", async () => {
    world.studio = { buttonStyle: "sharp" };
    open();
    await pass(1_000);
    expect(ui).toMatchObject({ style: "sharp", corners: "square" });
    expect(document.documentElement.dataset.style).toBe("sharp");
    act(() => ui.setStyle("soft"));
    await pass(1_000);
    expect(world.studio).toMatchObject({ style: "soft", corners: "soft", buttonTypes: DEFAULT_LOOK.buttonTypes });
  });
});

describe("picking a background", () => {
  it("moves between drawn, moving, plain and the map, and keeps the settings", async () => {
    open();
    await pass(200);
    act(() => ui.setScene({ ...ui.scene, strength: 90 }));
    act(() => ui.setBackground("orbs"));
    expect(ui).toMatchObject({ backdrop: "scene", scene: { style: "orbs", strength: 90 } });
    act(() => ui.setBackground("flow"));
    expect(ui).toMatchObject({ backdrop: "flow", scene: { style: "orbs", strength: 90 } });
    act(() => ui.setBackground("map"));
    expect(ui).toMatchObject({ mode: "sky", skyNav: true });
    act(() => ui.setBackground("plain"));
    expect(ui).toMatchObject({ mode: "standard", backdrop: "plain" });
  });

  it("shows it, also when theme colors were off", async () => {
    inBrowser({ themeScope: "neither" });
    open();
    await pass(200);
    act(() => ui.setBackground("hills"));
    expect(ui.themeScope).toBe("background");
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

  it.each(["cast", "plain bar"])("keeps accents, labels, lines and the name visible (%s)", async (bar) => {
    world.unlocked = THEMES.map((item) => item.id);
    open();
    await pass(200);
    const faint: string[] = [];
    for (const theme of THEMES) {
      act(() => ui.setTheme(theme.id));
      if (bar === "plain bar") act(() => ui.setSimpleSlot(2, "standard"));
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
        for (const part of ["deck", "app"]) {
          check(`${part} on the bar`, css(`--role-${part}`), css("--role-bar") || css("--color-surface"), 3);
          check(`${part} on the page`, css(`--page-${part}`), bg, 3);
        }
      });
    }
    expect(faint).toEqual([]);
  });
});

describe("telling themes apart", () => {
  it("keeps every button's label readable, at rest and under the mouse", () => {
    const faint: string[] = [];
    STAGES.forEach((stage, index) => {
      for (const theme of THEMES) {
        const page = litStage(index, "tan", theme.colors);
        const slots = castSlots(theme.colors, litStage(index, "tan").bg);
        const c = buttonColors({ colors: theme.colors, slots: [slots[2], slots[3], slots[4]], themed: true, bg: page.bg, surface: page.surface, text: page.text });
        const pairs = [["--btn-ink", "--btn-fill"], ["--btn-ink-hover", "--btn-fill-hover"], ["--nav-ink", "--nav-bg"]].map(([ink, fill]) => [c[ink], c[fill], fill]);
        for (const fill of ["--btn-tint", "--btn-tint-hover", "--btn-wash"]) pairs.push([page.text, c[fill], fill]);
        for (const [ink, fill, name] of pairs) if (contrast(ink, fill) < 4.5) faint.push(`${stage.id} ${theme.id} ${name} ${contrast(ink, fill).toFixed(2)}`);
      }
    });
    expect(faint).toEqual([]);
  });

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

describe("buttons and saved looks", () => {
  it("changes one type and leaves the rest of the style, until a style is picked again", async () => {
    open();
    await pass(200);
    act(() => ui.setStyle("pill"));
    act(() => ui.setButtonType("menu", { hover: "none" }));
    act(() => ui.setCorners("square"));
    const { buttons } = styleById("pill");
    expect(ui).toMatchObject({ style: "pill", corners: "square", buttonTypes: { ...buttons, menu: { ...buttons.menu, hover: "none" } } });
    expect(document.documentElement.dataset).toMatchObject({ corners: "square", hoverMenu: "none", hoverMain: "lift", lookAction: "tint" });
    act(() => ui.setStyle("pill"));
    expect(ui).toMatchObject({ corners: "round", buttonTypes: buttons });
  });

  it("keeps a changed button on the account", async () => {
    const first = open();
    await pass(200);
    act(() => ui.setButtonType("icon", { look: "outline", hover: "lift" }));
    await pass(1_000);
    first.unmount();
    localStorage.clear();
    open();
    await pass(1_000);
    expect(ui.buttonTypes.icon).toEqual({ look: "outline", hover: "lift" });
  });

  it("offers every look and hover effect it uses, no hover included", () => {
    expect(HOVERS[0].id).toBe("none");
    for (const { buttons } of SITE_STYLES)
      for (const { id } of BUTTON_TYPES) {
        expect(looksOf(id).map((look) => look.id)).toContain(buttons[id].look);
        expect(HOVERS.map((hover) => hover.id)).toContain(buttons[id].hover);
      }
  });

  it("brings back everything about a saved look", async () => {
    open();
    await pass(200);
    act(() => ui.setTheme("ember"));
    act(() => ui.setBackground("embers"));
    act(() => ui.setStyle("sharp"));
    act(() => ui.setButtonType("main", { hover: "lift" }));
    act(() => ui.setSimpleSlot(2, "standard"));
    act(() => ui.setStage(3));
    const kept = { theme: ui.theme, stage: ui.stage, backdrop: ui.backdrop, scene: ui.scene, style: ui.style, corners: ui.corners, buttonTypes: ui.buttonTypes, simpleSlots: ui.simpleSlots };
    act(() => ui.savePreset("Calm"));
    await pass(1_000);
    act(() => ui.setTheme("tide"));
    act(() => ui.setStage(0));
    act(() => ui.resetLook());
    expect(ui).toMatchObject({ backdrop: "scene", style: "soft" });
    act(() => ui.applyPreset(ui.presets[0].id));
    expect(ui).toMatchObject(kept);
  });

  it("still opens presets from both of the old modes", async () => {
    const simple = { design: "flow", slots: autoSlots(1), scope: "buttons" as const };
    world.studio = { presets: [{ ...preset("studio"), scene: { ...DEFAULT_LOOK.scene, style: "glass" } }, { ...preset("simple"), simple }, { ...preset("part"), kind: "button" }] };
    open();
    await pass(1_000);
    act(() => ui.applyPreset("studio"));
    expect(ui).toMatchObject({ backdrop: "scene", scene: { style: "glass" }, corners: "square" });
    act(() => ui.applyPreset("simple"));
    expect(ui).toMatchObject({ backdrop: "flow", themeScope: "buttons", corners: "soft" });
    act(() => ui.applyPreset("part"));
    expect(ui).toMatchObject({ backdrop: "flow", corners: "square" });
  });
});

describe("picking a theme", () => {
  it("keeps buttons that were customised", async () => {
    open();
    await pass(200);
    act(() => ui.setButtonType("action", { look: "words" }));
    act(() => ui.setTheme("ember"));
    expect(ui.theme).toBe("ember");
    expect(ui.buttonTypes.action.look).toBe("words");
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
});
