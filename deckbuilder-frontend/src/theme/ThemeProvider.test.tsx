import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { liveColors, logoColors } from "./applyLook";
import { BUTTON_TYPES, buttonColors, DEFAULT_BUTTONS } from "./buttons";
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
    expect(ui).toMatchObject({ backdrop: "scene", scene: DEFAULT_LOOK.scene, shape: "soft", panels: ["shadow"], buttonTypes: DEFAULT_LOOK.buttonTypes, simpleSlots: autoSlots(1) });
  });

  it("keeps Studio's picture, buttons and Image-Map", async () => {
    await load({ simple: false, simpleDesign: "blank", scene: glass, buttons: pill, mode: "sky" });
    expect(ui).toMatchObject({ backdrop: "scene", scene: glass, shape: "round", mode: "sky" });
  });

  it("keeps what Simple showed, not the Studio settings behind it", async () => {
    await load({ simple: true, simpleDesign: "blank", scene: glass, buttons: pill, mode: "sky" });
    expect(ui).toMatchObject({ backdrop: "plain", shape: "soft", buttonTypes: DEFAULT_LOOK.buttonTypes, mode: "standard" });
  });

  it("moves buttons from the old editor to the closest of the new choices", async () => {
    const edited = {
      primary: { rest: { shape: "sharp", effect: "none", alive: "drift", fill: "c1" }, hover: { effect: "raised" } },
      support: { rest: { shape: "sharp", effect: "none", fill: "c2" }, hover: { effect: "glow" } },
    };
    await load({ style: "glow", ownButtons: true, buttons: edited });
    expect(ui).toMatchObject({
      shape: "crisp",
      panels: ["glow"],
      buttonTypes: { main: { look: "solid", hover: ["moving", "lift"] }, action: { look: "tint", hover: ["glow"] }, icon: { look: "tint" } },
    });
  });

  it("splits a style picked earlier into its shape, panels and buttons", async () => {
    await load({ style: "glow", corners: "round", buttonTypes: { main: { look: "moving", hover: "lift" }, menu: { look: "bold", hover: "none" } } });
    expect(ui).toMatchObject({
      shape: "round",
      panels: ["glow"],
      buttonTypes: { main: { look: "solid", hover: ["moving", "lift"] }, menu: { look: "bold", hover: [] }, action: DEFAULT_BUTTONS.action },
    });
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

describe("the shape of the whole site", () => {
  it("is on the page, and reads the button look an account chose before", async () => {
    world.studio = { buttonStyle: "sharp" };
    open();
    await pass(1_000);
    expect(ui).toMatchObject({ shape: "crisp", panels: [] });
    expect(document.documentElement.dataset.shape).toBe("crisp");
    act(() => ui.setShape("soft"));
    await pass(1_000);
    expect(world.studio).toMatchObject({ shape: "soft", panels: [], buttonTypes: { choice: { look: "line" } } });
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
        for (const part of ["deck", "app"]) {
          const edge = css(`--logo-${part}-edge`);
          check(`${part} on its plate`, edge === "transparent" ? css(`--role-${part}`) : edge, css("--logo-plate"), 3);
        }
      });
    }
    expect(faint).toEqual([]);
  });
});

describe("telling themes apart", () => {
  it("keeps every button's label readable, in every color it can be given", () => {
    const faint = new Set<string>();
    STAGES.forEach((stage, index) => {
      for (const theme of THEMES) {
        const page = litStage(index, "tan", theme.colors);
        const slots = castSlots(theme.colors, litStage(index, "tan").bg);
        for (const { id } of BUTTON_TYPES)
          for (const color of [undefined, ...theme.colors.keys()]) {
            const c = buttonColors(id, { color, over: color }, { colors: theme.colors, slots: [slots[2], slots[3], slots[4]], themed: true, bg: page.bg, surface: page.surface, text: page.text });
            const check = (ink: string, on: string, least = 4.5) => {
              if (contrast(ink, c[on] ?? on) < least) faint.add(`${stage.id} ${theme.id} ${id} ${color} ${on}`);
            };
            check(c["--btn-ink"], "--btn-fill");
            check(c["--btn-ink"], "--btn-deep");
            check(c["--btn-ink-hover"], "--btn-fill-hover");
            for (const fill of ["--btn-tint", "--btn-tint-hover", "--btn-wash", "--btn-picked"]) check(page.text, fill);
            if (c["--fill-edge"] !== "transparent") check(c["--fill-edge"], page.bg, 3);
          }
      }
    });
    expect([...faint]).toEqual([]);
  });

  it("shows the name in any two colors, and one ink on a live bar", () => {
    const faint: string[] = [];
    for (const theme of THEMES) {
      const live = liveColors(theme.colors);
      for (const color of live.colors) if (contrast(live.ink, color) < 4.5) faint.push(`${theme.id} live ${color}`);
      const choices = ["standard" as const, "active" as const, ...theme.colors.keys()];
      for (const stage of STAGES)
        for (const deck of choices)
          for (const app of choices) {
            const logo = logoColors(theme.colors, [deck, app, 0, 0, 0], stage.bg, stage.text);
            if (logo.plate !== stage.bg) faint.push(`${stage.id} plate`);
            for (const [choice, { color, edge }] of [[deck, logo.deck], [app, logo.app]] as const)
              for (const seen of choice === "active" ? theme.colors : [color])
                // Either the color shows on the plate, or its outline shows on both.
                if (contrast(seen, stage.bg) < 3 && (edge === "transparent" || contrast(edge, stage.bg) < 3 || contrast(edge, seen) < 1.8))
                  faint.push(`${theme.id} ${stage.id} ${choice} ${seen}`);
          }
    }
    expect(faint).toEqual([]);
    // The color itself is never changed.
    expect(logoColors(["#0e68ab", "#f4efe2"], [1, "standard", 0, 0, 0], "#f6f4ef", "#14161c")).toEqual({
      plate: "#f6f4ef",
      deck: { color: "#f4efe2", edge: "#14161c", gap: "transparent" },
      app: { color: "#14161c", edge: "transparent", gap: "transparent" },
    });
  });

  it("outlines both halves of the name when asked, but only if one needs it", async () => {
    const name = (slots: [0 | 1 | "standard", 0 | 1 | "standard"], pair: boolean) => logoColors(["#0e68ab", "#f4efe2"], [...slots, 0, 0, 0], "#f6f4ef", "#14161c", pair);
    expect(name([1, 0], true)).toMatchObject({ deck: { edge: "#14161c" }, app: { color: "#0e68ab", edge: "#14161c", gap: "transparent" } });
    expect(name([1, "standard"], true).app).toEqual({ color: "#14161c", edge: "#14161c", gap: "#f6f4ef" });
    expect(name([0, "standard"], true)).toEqual(name([0, "standard"], false));
    open();
    await pass(1_000);
    act(() => ui.setLogoPair(true));
    await pass(1_000);
    expect(world.studio).toMatchObject({ logoPair: true, logoShape: "soft" });
  });

  it("keeps the shape of the name's plate apart from the site's", async () => {
    world.studio = { shape: "round" };
    open();
    await pass(1_000);
    expect(ui.logoShape).toBe("round");
    act(() => ui.setShape("crisp"));
    expect(ui).toMatchObject({ shape: "crisp", logoShape: "round" });
    act(() => ui.setLogoShape("slant"));
    await pass(1_000);
    expect(world.studio).toMatchObject({ shape: "crisp", logoShape: "slant" });
    expect(document.documentElement.dataset).toMatchObject({ shape: "crisp", logoShape: "slant" });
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
  it("stacks effects, and leaves the buttons alone when the shape changes", async () => {
    open();
    await pass(200);
    act(() => ui.setButtonType("menu", { hover: ["line", "glow"], rest: ["shadow"] }));
    act(() => ui.setShape("crisp"));
    act(() => ui.setPanels(["shadow", "glow"]));
    expect(ui).toMatchObject({ shape: "crisp", buttonTypes: { ...DEFAULT_BUTTONS, menu: { look: "fill", hover: ["line", "glow"], rest: ["shadow"] } } });
    expect(document.documentElement.dataset).toMatchObject({ shape: "crisp", panels: "shadow glow", hoverMenu: "line glow", restMenu: "shadow" });
    act(() => ui.setButtonType("menu", { hover: [] }));
    expect(document.documentElement.dataset.hoverMenu).toBe("");
  });

  it("keeps a changed button on the account", async () => {
    const first = open();
    await pass(200);
    act(() => ui.setButtonType("icon", { look: "outline", hover: ["lift"], color: 1 }));
    await pass(1_000);
    first.unmount();
    localStorage.clear();
    open();
    await pass(1_000);
    expect(ui.buttonTypes.icon).toEqual({ look: "outline", rest: [], hover: ["lift"], color: 1 });
    act(() => ui.setButtonType("icon", { color: undefined }));
    await pass(1_000);
    expect(JSON.parse(JSON.stringify(world.studio)).buttonTypes.icon).toEqual({ look: "outline", rest: [], hover: ["lift"] });
  });

  it("offers every look and effect it starts with", () => {
    for (const { id, looks, hovers } of BUTTON_TYPES) {
      expect(looks.map((item) => item.id)).toContain(DEFAULT_BUTTONS[id].look);
      expect(hovers.map((item) => item.id)).toEqual(expect.arrayContaining(DEFAULT_BUTTONS[id].hover));
    }
  });

  it("brings back everything about a saved look", async () => {
    open();
    await pass(200);
    act(() => ui.setTheme("ember"));
    act(() => ui.setBackground("embers"));
    act(() => ui.setShape("crisp"));
    act(() => ui.setButtonType("main", { hover: ["lift"] }));
    act(() => ui.setSimpleSlot(2, "standard"));
    act(() => ui.setStage(3));
    const kept = { theme: ui.theme, stage: ui.stage, backdrop: ui.backdrop, scene: ui.scene, shape: ui.shape, panels: ui.panels, buttonTypes: ui.buttonTypes, simpleSlots: ui.simpleSlots };
    act(() => ui.savePreset("Calm"));
    await pass(1_000);
    act(() => ui.setTheme("tide"));
    act(() => ui.setStage(0));
    act(() => ui.resetLook());
    expect(ui).toMatchObject({ backdrop: "scene", shape: "soft" });
    act(() => ui.applyPreset(ui.presets[0].id));
    expect(ui).toMatchObject(kept);
  });

  it("still opens presets from both of the old modes", async () => {
    const simple = { design: "flow", slots: autoSlots(1), scope: "buttons" as const };
    world.studio = { presets: [{ ...preset("studio"), scene: { ...DEFAULT_LOOK.scene, style: "glass" } }, { ...preset("simple"), simple }, { ...preset("part"), kind: "button" }] };
    open();
    await pass(1_000);
    act(() => ui.applyPreset("studio"));
    expect(ui).toMatchObject({ backdrop: "scene", scene: { style: "glass" }, shape: "crisp" });
    act(() => ui.applyPreset("simple"));
    expect(ui).toMatchObject({ backdrop: "flow", themeScope: "buttons", shape: "soft" });
    act(() => ui.applyPreset("part"));
    expect(ui).toMatchObject({ backdrop: "flow", shape: "crisp" });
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
