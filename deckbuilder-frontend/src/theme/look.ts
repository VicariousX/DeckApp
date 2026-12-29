import { backdropFrom, mapWasHidden, sceneUnderSimple, type Backdrop } from "./background";
import { castSlots, litStage } from "./cast";
import { DEFAULT_FINISH, readFinish, type ButtonTypes, type LogoShape, type PanelEffect, type Shape } from "./buttons";
import { readButtonLabels, type ButtonLabelMap } from "./buttonLabels";
import { readPresets, type PaintPreset } from "./presets";
import { DEFAULT_SCENE, readScene, sceneFromRecipe, type Scene } from "./scene";
import { autoSlots, readSimpleSlots, readThemeScope, type SimpleSlots, type ThemeScope } from "./simple";
import { readLampTint, stageFromLift, STAGES, type LampTintId } from "./stages";
import { isAppTheme, STARTER_THEME, themeById, type AppThemeId } from "./themes";

export type AppMode = "standard" | "sky";

/** Everything a person can choose about how the app looks. Saved whole, in the browser and on the account. */
export type Look = {
  theme: AppThemeId;
  mode: AppMode;
  stage: number;
  lampTint: LampTintId;
  backdrop: Backdrop;
  /** The drawn picture. Its strength, size and seed also set the moving backgrounds. */
  scene: Scene;
  /** The corners of the whole site. */
  shape: Shape;
  /** The plate behind the name in the top bar. */
  logoShape: LogoShape;
  /** When one half of the name needs an outline, the other gets it too. */
  logoPair: boolean;
  /** What panels have around them. */
  panels: PanelEffect[];
  /** The look, effects and colors of each type of button. */
  buttonTypes: ButtonTypes;
  presets: PaintPreset[];
  buttonLabels: ButtonLabelMap;
  labelMode: boolean;
  simpleSlots: SimpleSlots;
  themeScope: ThemeScope;
  deckOverride: boolean;
};

export type LookKey = keyof Look;

export const DEFAULT_LOOK: Look = {
  theme: STARTER_THEME,
  mode: "standard",
  stage: 0,
  lampTint: "tan",
  backdrop: "scene",
  scene: DEFAULT_SCENE,
  ...DEFAULT_FINISH,
  presets: [],
  buttonLabels: {},
  labelMode: false,
  // The slots Arcane gets when it is picked, so the name stays readable on its own bar.
  simpleSlots: autoSlots(themeById(STARTER_THEME).colors.length),
  themeScope: "both",
  deckOverride: false,
};

/** The starting slots until December 2026. Saved copies still count as untouched. */
const OLD_DEFAULT_SLOTS = autoSlots(5);

export const LOOK_KEYS = Object.keys(DEFAULT_LOOK) as LookKey[];

const bool = (value: unknown) => (typeof value === "boolean" ? value : undefined);

/** Each reads one saved value, or returns undefined when there is nothing usable. */
const READERS: { [K in LookKey]: (value: unknown, all: Record<string, unknown>) => Look[K] | undefined } = {
  theme: (value) => (typeof value === "string" && isAppTheme(value) ? value : undefined),
  mode: (value, all) => (mapWasHidden(all) ? "standard" : value === "standard" || value === "sky" ? value : undefined),
  stage: (value) => (typeof value === "number" && STAGES[value] ? value : undefined),
  lampTint: (value) => (value ? readLampTint(value) : undefined),
  backdrop: (_, all) => backdropFrom(all),
  scene: (value, all) => sceneUnderSimple(all) ?? readScene(value) ?? sceneFromRecipe(all.recipe),
  shape: (_, all) => finish(all)?.shape,
  logoShape: (_, all) => finish(all)?.logoShape,
  logoPair: (_, all) => finish(all)?.logoPair,
  panels: (_, all) => finish(all)?.panels,
  buttonTypes: (_, all) => finish(all)?.buttonTypes,
  presets: (value) => (Array.isArray(value) ? readPresets(value) : undefined),
  buttonLabels: (value) => (value && typeof value === "object" ? readButtonLabels(value) : undefined),
  labelMode: bool,
  simpleSlots: (value, all) => (Array.isArray(value) ? readSimpleSlots(value, 5, all.simpleMotion) : undefined),
  themeScope: (value) => (value ? readThemeScope(value) : undefined),
  deckOverride: bool,
};

function finish(all: Record<string, unknown>) {
  const styled = all.style !== undefined || (all.buttonStyle !== undefined && all.buttonStyle !== "custom");
  // Only Studio showed edited buttons, until the styles came. Then a switch did.
  const edited = all.ownButtons === true || all.buttonStyle === "custom" || (all.simple === false && all.ownButtons === undefined && !styled);
  const found = readFinish(all, edited);
  // Before the button types, a main button moved because its color did.
  if (all.buttonTypes || !Array.isArray(all.simpleSlots) || all.simpleSlots[3] !== "active") return found;
  const { buttonTypes, ...rest } = found ?? DEFAULT_FINISH;
  const { main } = buttonTypes;
  return { ...rest, buttonTypes: { ...buttonTypes, main: { ...main, hover: ["moving" as const, ...main.hover.filter((item) => item !== "moving")] } } };
}

/** The parts of a saved look that are present and valid. */
export function readLook(value: unknown): Partial<Look> {
  const all = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const out: Partial<Record<LookKey, unknown>> = {};
  for (const key of LOOK_KEYS) {
    const read = READERS[key](all[key], all);
    if (read !== undefined) out[key] = read;
  }
  return out as Partial<Look>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function isDefault(look: Look, key: LookKey): boolean {
  return same(look[key], DEFAULT_LOOK[key]);
}

const slotsUntouched = (look: Look) =>
  same(look.simpleSlots, autoSlots(themeById(look.theme).colors.length)) ||
  same(look.simpleSlots, OLD_DEFAULT_SLOTS) ||
  isDefault(look, "simpleSlots");

/** The slots to show for these colors, which can be an open deck's. Stored starting slots only mean "untouched". */
export function slotsFor(look: Look, colors: string[]): SimpleSlots {
  return slotsUntouched(look) ? castSlots(colors, litStage(look.stage, look.lampTint).bg) : look.simpleSlots;
}

/** What changes when another theme is picked. Color slots chosen by hand stay, as far as the theme has that many colors. */
export function changeTheme(look: Look, theme: AppThemeId): Partial<Look> {
  const count = themeById(theme).colors.length;
  return { theme, simpleSlots: slotsUntouched(look) ? autoSlots(count) : readSimpleSlots(look.simpleSlots, count) };
}

const LOOK_STORE = "deckapp-look";

export function readStoredLook(): Look {
  try {
    const stored = localStorage.getItem(LOOK_STORE);
    return { ...DEFAULT_LOOK, ...readLook(stored ? JSON.parse(stored) : readOldStorage()) };
  } catch {
    return DEFAULT_LOOK;
  }
}

export function storeLook(look: Look) {
  try {
    localStorage.setItem(LOOK_STORE, JSON.stringify(look));
  } catch {
    /* ignore */
  }
}

/** Until December 2026 each setting had its own key in the browser. */
function readOldStorage(): Record<string, unknown> {
  const text = (name: string) => localStorage.getItem(`deckapp-${name}`);
  const flag = (name: string) => (text(name) === null ? undefined : text(name) === "on");
  const json = (name: string): unknown => {
    try {
      return JSON.parse(text(name) ?? "null");
    } catch {
      return null;
    }
  };
  const number = (name: string) => (text(name) === null ? undefined : Number(text(name)));
  const lift = number("mode-lift");
  const paints = json("paints");
  return {
    theme: text("theme"),
    mode: text("skynav.v2") === "on" ? "sky" : text("mode"),
    stage: number("stage") ?? (text("mode") === "light" ? STAGES.length - 1 : lift === undefined ? undefined : stageFromLift(lift)),
    lampTint: text("lamp-tint"),
    // Older still: one list of paints for each theme.
    recipe: Array.isArray(paints) ? paints : (paints as Record<string, unknown> | null)?.[text("theme") ?? ""],
    buttons: json("buttons"),
    presets: json("presets"),
    buttonLabels: json("button-labels"),
    labelMode: flag("label-mode"),
    simple: flag("simple"),
    simpleDesign: text("simple-design"),
    simpleMotion: text("simple-motion"),
    simpleSlots: json("simple-slots"),
    themeScope: text("theme-scope"),
    deckOverride: flag("deck-override"),
  };
}
