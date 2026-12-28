import { castSlots, litStage } from "./cast";
import { curatedWeights, DEFAULT_WEIGHTS, readButtonWeights, type ButtonWeights } from "./buttons";
import { readButtonLabels, type ButtonLabelMap } from "./buttonLabels";
import { isPaintStyle, type ColorPaint } from "./paint";
import { readPresets, type PaintPreset } from "./presets";
import {
  autoSlots,
  readSimpleDesign,
  readSimpleMotion,
  readSimpleSlots,
  readThemeScope,
  type SimpleDesign,
  type SimpleMotion,
  type SimpleSlots,
  type ThemeScope,
} from "./simple";
import { readLampTint, stageFromLift, STAGES, type LampTintId } from "./stages";
import { isAppTheme, STARTER_THEME, themeById, type AppThemeId } from "./themes";

export type AppMode = "standard" | "sky";

/** Everything a person can choose about how the app looks. Saved whole, in the browser and on the account. */
export type Look = {
  theme: AppThemeId;
  mode: AppMode;
  stage: number;
  lampTint: LampTintId;
  recipe: ColorPaint[];
  balanced: boolean;
  rotation: number;
  peek: boolean;
  buttons: ButtonWeights;
  presets: PaintPreset[];
  buttonLabels: ButtonLabelMap;
  labelMode: boolean;
  simple: boolean;
  simpleDesign: SimpleDesign;
  simpleMotion: SimpleMotion;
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
  recipe: [],
  balanced: false,
  rotation: 0,
  peek: true,
  buttons: DEFAULT_WEIGHTS,
  presets: [],
  buttonLabels: {},
  labelMode: false,
  simple: true,
  simpleDesign: "still",
  simpleMotion: "static",
  // The slots Arcane gets when it is picked, so the name stays readable on its own bar.
  simpleSlots: autoSlots(themeById(STARTER_THEME).colors.length),
  themeScope: "both",
  deckOverride: false,
};

/** The starting slots until December 2026. Saved copies still count as untouched. */
const OLD_DEFAULT_SLOTS = autoSlots(5);

export const LOOK_KEYS = Object.keys(DEFAULT_LOOK) as LookKey[];

const bool = (value: unknown) => (typeof value === "boolean" ? value : undefined);
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Each reads one saved value, or returns undefined when there is nothing usable. */
const READERS: { [K in LookKey]: (value: unknown, all: Record<string, unknown>) => Look[K] | undefined } = {
  theme: (value) => (typeof value === "string" && isAppTheme(value) ? value : undefined),
  mode: (value) => (value === "standard" || value === "sky" ? value : undefined),
  stage: (value) => (typeof value === "number" && STAGES[value] ? value : undefined),
  lampTint: (value) => (value ? readLampTint(value) : undefined),
  recipe: (value) => (Array.isArray(value) ? value.filter((item) => item && isPaintStyle(item.style)) : undefined),
  balanced: bool,
  rotation: (value) => (typeof value === "number" && Number.isFinite(value) ? turn(value) : undefined),
  peek: bool,
  buttons: (value) => (value ? readButtonWeights(value) : undefined),
  presets: (value) => (Array.isArray(value) ? readPresets(value) : undefined),
  buttonLabels: (value) => (value && typeof value === "object" ? readButtonLabels(value) : undefined),
  labelMode: bool,
  simple: bool,
  simpleDesign: (value) => (value ? readSimpleDesign(value) : undefined),
  simpleMotion: (value) => (value ? readSimpleMotion(value) : undefined),
  simpleSlots: (value, all) => (Array.isArray(value) ? readSimpleSlots(value, 5, all.simpleMotion) : undefined),
  themeScope: (value) => (value ? readThemeScope(value) : undefined),
  deckOverride: bool,
};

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

const buttonsUntouched = (look: Look) =>
  same(look.buttons, curatedWeights(autoSlots(themeById(look.theme).colors.length))) || isDefault(look, "buttons");

/** Studio's buttons. Until they are edited, they are the ones the Simple look has. */
export function buttonsFor(look: Look, slots: SimpleSlots): ButtonWeights {
  return buttonsUntouched(look) ? curatedWeights(slots) : look.buttons;
}

/**
 * What changes when another theme is picked. Color slots and buttons follow the
 * new theme only while they still are what the old theme set. Once customised,
 * they stay.
 */
export function changeTheme(look: Look, theme: AppThemeId): Partial<Look> {
  const count = themeById(theme).colors.length;
  const after = autoSlots(count);
  return {
    theme,
    simpleSlots: slotsUntouched(look) ? after : readSimpleSlots(look.simpleSlots, count),
    ...(buttonsUntouched(look) ? { buttons: curatedWeights(after) } : {}),
  };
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
    balanced: flag("paint-balance"),
    rotation: number("paint-rotation"),
    peek: flag("paint-peek"),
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
