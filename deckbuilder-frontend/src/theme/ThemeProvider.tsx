import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../auth/AuthProvider";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { applyAccent, type AccentTone } from "./accent";
import { adjustStage, contrast, inkOn } from "./contrast";
import {
  composeArtwork,
  isPaintStyle,
  PAINT_STYLES,
  reconcile,
  sameLength,
  sameOpacity,
  sameWeight,
  starterStyles,
  withWeight,
  type Artwork,
  type ColorPaint,
  type PaintStyle,
} from "./paint";
import { applyButtonWeights, curatedWeights, DEFAULT_WEIGHTS, readButtonWeights, type ButtonWeights } from "./buttons";
import { readButtonLabels, type ButtonLabelMap } from "./buttonLabels";
import type { ButtonLevel } from "../components/Button";
import { STAGES, readLampTint, stageFromLift, withLampTint, type LampTintId } from "./stages";
import { loadPaintStudio, readPresets, savePaintStudio, type PaintPreset, type PresetKind } from "./paintStudio";
import { syncUnlockedThemes } from "./unlocks";
import { autoSlots, readSimpleDesign, readSimpleMotion, readSimpleSlots, readThemeScope, type SimpleDesign, type SimpleMotion, type SimpleSlots, type SlotChoice, type ThemeScope } from "./simple";
import { isAppTheme, STARTER_THEME, themeById, THEME_IDS, type AppThemeId } from "./themes";

const STORAGE_KEY = "deckapp-theme";
const MODE_KEY = "deckapp-mode";
const STAGE_KEY = "deckapp-stage";
const LAMP_KEY = "deckapp-lamp-tint";
const PAINT_KEY = "deckapp-paints";
const SKY_KEY = "deckapp-skynav.v2";
const BALANCE_KEY = "deckapp-paint-balance";
const ROTATION_KEY = "deckapp-paint-rotation";
const PEEK_KEY = "deckapp-paint-peek";
const BUTTON_KEY = "deckapp-buttons";
const PRESET_KEY = "deckapp-presets";
const LABEL_KEY = "deckapp-button-labels";
const LABEL_MODE_KEY = "deckapp-label-mode";
const SIMPLE_KEY = "deckapp-simple";
const SIMPLE_DESIGN_KEY = "deckapp-simple-design";
const THEME_SCOPE_KEY = "deckapp-theme-scope";
const DECK_OVERRIDE_KEY = "deckapp-deck-override";
const SIMPLE_MOTION_KEY = "deckapp-simple-motion";
const SIMPLE_SLOTS_KEY = "deckapp-simple-slots";

export type AppMode = "standard" | "sky";

type ThemeContextValue = {
  theme: AppThemeId;
  setTheme: (theme: AppThemeId) => void;
  toggleTheme: () => void;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  stage: number;
  setStage: (stage: number) => void;
  lampTint: LampTintId;
  setLampTint: (tint: LampTintId) => void;
  paints: ColorPaint[];
  artwork: Artwork[];
  setPaintStyle: (index: number, style: PaintStyle) => void;
  setPaintWeight: (index: number, weight: number) => void;
  setPaintLength: (index: number, length: number) => void;
  setPaintOpacity: (index: number, opacity: number) => void;
  setPaintAim: (index: number, aim: number) => void;
  setPaintReach: (index: number, reach: number) => void;
  setAllStyle: (style: PaintStyle) => void;
  setAllWeight: (weight: number) => void;
  setAllLength: (length: number) => void;
  setAllReach: (reach: number) => void;
  setAllOpacity: (opacity: number) => void;
  movePaint: (from: number, to: number) => void;
  balanced: boolean;
  setBalanced: (on: boolean) => void;
  rotation: number;
  setRotation: (rotation: number) => void;
  peek: boolean;
  setPeek: (on: boolean) => void;
  buttons: ButtonWeights;
  setButtons: (weights: ButtonWeights) => void;
  presets: PaintPreset[];
  savePreset: (name: string, kind: PresetKind) => void;
  applyPreset: (id: string) => void;
  removePreset: (id: string) => void;
  unlocked: AppThemeId[];
  unlockedStyles: PaintStyle[];
  skyNav: boolean;
  setSkyNav: (on: boolean) => void;
  labelMode: boolean;
  setLabelMode: (on: boolean) => void;
  buttonLabels: ButtonLabelMap;
  setButtonLabel: (key: string, level: ButtonLevel | null) => void;
  simple: boolean;
  setSimple: (on: boolean) => void;
  simpleDesign: SimpleDesign;
  setSimpleDesign: (design: SimpleDesign) => void;
  simpleMotion: SimpleMotion;
  setSimpleMotion: (motion: SimpleMotion) => void;
  simpleSlots: SimpleSlots;
  setSimpleSlot: (index: number, choice: SlotChoice) => void;
  themeScope: ThemeScope;
  setThemeScope: (scope: ThemeScope) => void;
  deckOverride: boolean;
  setDeckOverride: (on: boolean) => void;
  setDeckColors: (colors: string[] | null) => void;
  activeColors: string[];
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

type ButtonLabelContextValue = {
  labelMode: boolean;
  labels: ButtonLabelMap;
  setButtonLabel: (key: string, level: ButtonLevel | null) => void;
};

const ButtonLabelContext = createContext<ButtonLabelContextValue | null>(null);

function readStoredTheme(): AppThemeId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isAppTheme(stored)) return stored;
  } catch {
    /* ignore */
  }
  return STARTER_THEME;
}

function isMode(value: string | null): value is AppMode {
  return value === "standard" || value === "sky";
}

function readMode(): AppMode {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    if (stored === "sky" || localStorage.getItem(SKY_KEY) === "on") return "sky";
    if (isMode(stored)) return stored;
  } catch {
    /* ignore */
  }
  return "standard";
}

function readStage(): number {
  try {
    const stored = Number(localStorage.getItem(STAGE_KEY));
    if (Number.isInteger(stored) && stored >= 0 && stored < STAGES.length) return stored;
    const previous = localStorage.getItem(MODE_KEY);
    if (previous === "light") return STAGES.length - 1;
    const lift = Number(localStorage.getItem("deckapp-mode-lift"));
    if (Number.isFinite(lift)) return stageFromLift(lift);
  } catch {
    /* ignore */
  }
  return 0;
}

function readRecipe(): ColorPaint[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PAINT_KEY) || "null") as unknown;
    const lists: ColorPaint[][] = [];
    if (Array.isArray(parsed)) lists.push(parsed as ColorPaint[]);
    else if (parsed && typeof parsed === "object") {
      const bag = parsed as Record<string, unknown>;
      const theme = localStorage.getItem(STORAGE_KEY);
      if (theme && Array.isArray(bag[theme]) && bag[theme].length) {
        return (bag[theme] as ColorPaint[]).filter((item) => item && isPaintStyle(item.style));
      }
      for (const value of Object.values(bag)) {
        if (Array.isArray(value)) lists.push(value as ColorPaint[]);
      }
    }
    const best = lists.sort((a, b) => b.length - a.length)[0] ?? [];
    return best.filter((item) => item && typeof item === "object" && isPaintStyle(item.style));
  } catch {
    return [];
  }
}

function readFlag(key: string, fallback: boolean) {
  try {
    const stored = localStorage.getItem(key);
    if (stored === "on") return true;
    if (stored === "off") return false;
  } catch {
    /* ignore */
  }
  return fallback;
}

function applyStage(mode: AppMode, index: number, theme: AppThemeId, tint: LampTintId, colors?: string[] | null) {
  const root = document.documentElement;
  const stage = withLampTint(STAGES[index] ?? STAGES[0], tint);
  const tone: AccentTone = stage.tone;
  root.dataset.mode = mode;
  root.dataset.stage = stage.id;
  root.dataset.tone = tone;
  root.dataset.skynav = mode === "sky" ? "on" : "off";
  const tuned = adjustStage(stage);
  root.style.setProperty("--color-bg", stage.bg);
  root.style.setProperty("--color-surface", stage.surface);
  root.style.setProperty("--color-surface-alt", stage.surfaceAlt);
  root.style.setProperty("--color-surface-highlight", stage.highlight);
  root.style.setProperty("--color-border", tuned.border);
  root.style.setProperty("--color-border-strong", stage.borderStrong);
  root.style.setProperty("--color-text", tuned.text);
  root.style.setProperty("--color-text-muted", tuned.muted);
  root.style.setProperty("--mid-strength", String(mode === "sky" ? stage.mid * 0.45 : stage.mid));
  const meta = themeById(theme);
  applyAccent(colors?.length ? { ...meta, colors } : meta, tone, tuned.text);
}

const SIMPLE_ROLES = ["deck", "app", "bar", "button", "hover"] as const;

function slotFlag(role: string) {
  return `slot${role[0].toUpperCase()}${role.slice(1)}`;
}

function writeFlow(colors: string[], text: string) {
  let tag = document.getElementById("simple-flow") as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "simple-flow";
    document.head.appendChild(tag);
  }
  const root = document.documentElement;
  const n = Math.max(1, Math.min(5, colors.length));
  root.style.setProperty("--simple-n", String(n));
  root.style.setProperty("--simple-speed", `${Math.max(10, n * 3)}s`);
  if (n < 2) {
    tag.textContent = "";
    root.style.removeProperty("--simple-drift");
    return;
  }
  const tone = (step: number) => colors[((step % n) + n) % n];
  const stops: string[] = [];
  for (let step = 0; step <= n * 2; step += 1) {
    const at = (step / (n * 2)) * 100;
    stops.push(`${tone(step)} ${at}%`);
  }
  const gradient = `linear-gradient(90deg in oklch shorter hue, ${stops.join(", ")})`;
  const frames = Array.from({ length: n + 1 }, (_, step) => {
    const at = (step / n) * 100;
    const color = tone(step);
    return `${at}%{color:${inkOn(color, text)} !important}`;
  });
  const pair = Array.from({ length: n }, (_, step) => {
    const start = (step / n) * 100;
    const hold = step === n - 1 ? 100 : ((step + 1) / n) * 100 - 0.01;
    const color = tone(step);
    const ink = inkOn(color, text);
    return `${start}%,${hold}%{background-color:${color} !important;color:${ink} !important;-webkit-text-fill-color:${ink} !important}`;
  });
  tag.textContent = `:root{--simple-drift:${gradient}}@keyframes simple-ink{${frames.join("")}}@keyframes simple-pair{${pair.join("")}}`;
}

function applySimpleSlots(enabled: boolean, colors: string[], slots: SimpleSlots, surface: string, border: string, text: string, scope: ThemeScope) {
  const root = document.documentElement;
  const count = Math.max(1, colors.length);
  const barChoice = slots[2];
  const barColor = typeof barChoice === "number" ? colors[Math.min(barChoice, count - 1)] ?? surface : surface;
  writeFlow(enabled ? colors : [], text);
  const onButtons = scope === "buttons" || scope === "both";
  SIMPLE_ROLES.forEach((role, index) => {
    const flag = slotFlag(role);
    root.style.removeProperty(`--role-${role}`);
    root.style.removeProperty(`--role-${role}-ink`);
    if (!enabled || !onButtons) {
      delete root.dataset[flag];
      return;
    }
    const choice = slots[index];
    const logo = index < 2;
    const backdrop = logo && typeof barChoice === "number" ? barColor : surface;
    if (choice === "active" && colors.length > 1) {
      root.dataset[flag] = "active";
      return;
    }
    if (choice === "standard" || (logo && choice === "active")) {
      root.dataset[flag] = "standard";
      if (role === "app" && typeof barChoice !== "number") return;
      root.style.setProperty(`--role-${role}`, inkOn(backdrop, text));
      return;
    }
    const color = colors[Math.min(typeof choice === "number" ? choice : 0, count - 1)] ?? colors[0];
    if (logo && color && contrast(color, backdrop) < 3) {
      root.dataset[flag] = "guard";
      root.style.setProperty(`--role-${role}`, color);
      root.style.setProperty(`--role-${role}-ink`, inkOn(backdrop, text));
      return;
    }
    root.dataset[flag] = "color";
    if (!color) return;
    root.style.setProperty(`--role-${role}`, color);
    root.style.setProperty(`--role-${role}-ink`, inkOn(color, text));
  });
  if (!onButtons) return;
  const pick = (choice: (typeof slots)[number], fallback: string) =>
    typeof choice === "number" ? colors[Math.min(choice, count - 1)] ?? fallback : fallback;
  const button = pick(slots[3], colors[0] ?? "#6d5efc");
  const hover = pick(slots[4], colors[1] ?? button);
  const bar = pick(slots[2], colors[0] ?? button);
  const lead = inkOn(button, text);
  root.style.setProperty("--color-accent", button);
  root.style.setProperty("--color-accent-2", hover);
  root.style.setProperty("--color-accent-soft", hover);
  root.style.setProperty("--color-accent-glow", `color-mix(in oklab, ${button} 28%, transparent)`);
  root.style.setProperty("--color-accent-glow-2", `color-mix(in oklab, ${hover} 22%, transparent)`);
  root.style.setProperty("--color-text-accent", typeof slots[0] === "number" ? pick(slots[0], button) : button);
  root.style.setProperty("--color-border-accent", hover);
  root.style.setProperty("--color-on-accent", lead);
  root.style.setProperty("--color-accent-contrast", lead);
  root.style.setProperty("--focus-ring", `0 0 0 2px ${button}`);
  root.style.setProperty("--color-border", `color-mix(in srgb, ${hover} 40%, ${border})`);
  root.style.setProperty("--color-border-strong", `color-mix(in srgb, ${button} 58%, ${border})`);
  root.style.setProperty("--color-surface", `color-mix(in srgb, ${bar} 14%, ${surface})`);
  root.style.setProperty("--color-surface-alt", `color-mix(in srgb, ${hover} 18%, ${surface})`);
  root.style.setProperty("--nav-bg", `color-mix(in srgb, ${button} 20%, ${surface})`);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pending = useRef(readStoredTheme());
  const [theme, setThemeState] = useState<AppThemeId>(STARTER_THEME);
  const [mode, setModeState] = useState<AppMode>(readMode);
  const [stage, setStageState] = useState(readStage);
  const [lampTint, setLampTintState] = useState<LampTintId>(() => {
    try {
      return readLampTint(localStorage.getItem(LAMP_KEY));
    } catch {
      return "tan";
    }
  });
  const [recipe, setRecipe] = useState<ColorPaint[]>(readRecipe);
  const [balanced, setBalancedState] = useState(() => readFlag(BALANCE_KEY, false));
  const [rotation, setRotationState] = useState(() => {
    const stored = Number(localStorage.getItem(ROTATION_KEY));
    return Number.isFinite(stored) ? ((stored % 360) + 360) % 360 : 0;
  });
  const [peek, setPeekState] = useState(() => readFlag(PEEK_KEY, true));
  const [buttons, setButtonsState] = useState<ButtonWeights>(() => {
    try {
      return readButtonWeights(JSON.parse(localStorage.getItem(BUTTON_KEY) || "null"));
    } catch {
      return DEFAULT_WEIGHTS;
    }
  });
  const [buttonLabels, setButtonLabels] = useState<ButtonLabelMap>(() => {
    try {
      return readButtonLabels(JSON.parse(localStorage.getItem(LABEL_KEY) || "null"));
    } catch {
      return {};
    }
  });
  const [labelMode, setLabelModeState] = useState(() => {
    try {
      return localStorage.getItem(LABEL_MODE_KEY) === "on";
    } catch {
      return false;
    }
  });
  const [simple, setSimpleState] = useState(() => readFlag(SIMPLE_KEY, false));
  const [simpleDesign, setSimpleDesignState] = useState<SimpleDesign>(() => readSimpleDesign(localStorage.getItem(SIMPLE_DESIGN_KEY)));
  const [themeScope, setThemeScopeState] = useState<ThemeScope>(() => readThemeScope(localStorage.getItem(THEME_SCOPE_KEY)));
  const [deckOverride, setDeckOverrideState] = useState(() => readFlag(DECK_OVERRIDE_KEY, false));
  const [deckColors, setDeckColorsState] = useState<string[] | null>(null);
  const [simpleMotion, setSimpleMotionState] = useState<SimpleMotion>(() => readSimpleMotion(localStorage.getItem(SIMPLE_MOTION_KEY)));
  const [simpleSlots, setSimpleSlotsState] = useState<SimpleSlots>(() => {
    try {
      return readSimpleSlots(JSON.parse(localStorage.getItem(SIMPLE_SLOTS_KEY) || "null"), 5, localStorage.getItem(SIMPLE_MOTION_KEY));
    } catch {
      return autoSlots(5);
    }
  });
  const [presets, setPresets] = useState<PaintPreset[]>(() => {
    try {
      return readPresets(JSON.parse(localStorage.getItem(PRESET_KEY) || "[]"));
    } catch {
      return [];
    }
  });
  const [studioReady, setStudioReady] = useState(false);
  const [unlocked, setUnlocked] = useState<AppThemeId[]>([STARTER_THEME]);
  const owner = isProxyAdmin(user);
  const unlockedStyles = useMemo(
    () => (owner ? PAINT_STYLES.map((item) => item.id) : starterStyles()),
    [owner]
  );
  const palette = deckOverride && deckColors?.length ? deckColors : null;
  const basePaints = useMemo(() => {
    const base = reconcile(themeById(theme).colors, recipe, unlockedStyles);
    if (!palette) return base;
    return base.map((paint, index) => ({ ...paint, color: palette[index % palette.length] }));
  }, [theme, recipe, unlockedStyles, palette]);
  const paints = useMemo(() => {
    if (!balanced || basePaints.length === 0) return basePaints;
    const step = 360 / basePaints.length;
    return basePaints.map((paint, index) => ({
      ...paint,
      aim: (rotation + index * step) % 360,
    }));
  }, [basePaints, balanced, rotation]);
  const strength = 0.78 + (STAGES[stage]?.mid ?? 1) * 0.22;

  useEffect(() => {
    const colors = palette ?? themeById(theme).colors;
    applyStage(simple ? "standard" : mode, stage, theme, lampTint, colors);
    const lit = withLampTint(STAGES[stage] ?? STAGES[0], lampTint);
    const tuned = adjustStage(lit);
    applySimpleSlots(simple, colors, simpleSlots, lit.surface, tuned.border, tuned.text, themeScope);
    const root = document.documentElement;
    root.dataset.simple = simple ? "on" : "off";
    root.dataset.themeScope = themeScope;
    root.dataset.simpleMotion = simpleMotion;
    try {
      localStorage.setItem(MODE_KEY, mode);
      localStorage.setItem(STAGE_KEY, String(stage));
      localStorage.setItem(LAMP_KEY, lampTint);
      localStorage.setItem(PAINT_KEY, JSON.stringify(recipe));
      localStorage.setItem(BALANCE_KEY, balanced ? "on" : "off");
      localStorage.setItem(ROTATION_KEY, String(rotation));
      localStorage.setItem(PEEK_KEY, peek ? "on" : "off");
      localStorage.setItem(BUTTON_KEY, JSON.stringify(buttons));
      localStorage.setItem(LABEL_KEY, JSON.stringify(buttonLabels));
      localStorage.setItem(LABEL_MODE_KEY, labelMode ? "on" : "off");
      localStorage.setItem(SIMPLE_KEY, simple ? "on" : "off");
      localStorage.setItem(SIMPLE_DESIGN_KEY, simpleDesign);
      localStorage.setItem(THEME_SCOPE_KEY, themeScope);
      localStorage.setItem(DECK_OVERRIDE_KEY, deckOverride ? "on" : "off");
      localStorage.setItem(SIMPLE_MOTION_KEY, simpleMotion);
      localStorage.setItem(SIMPLE_SLOTS_KEY, JSON.stringify(simpleSlots));
      localStorage.setItem(PRESET_KEY, JSON.stringify(presets));
      localStorage.setItem(SKY_KEY, mode === "sky" ? "on" : "off");
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [mode, stage, theme, recipe, balanced, rotation, peek, buttons, buttonLabels, labelMode, presets, lampTint, simple, simpleDesign, simpleMotion, simpleSlots, themeScope, deckOverride, palette]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    for (const id of THEME_IDS) root.classList.remove(`theme-${id}`);
    root.classList.add(`theme-${theme}`);
    const edge = paints.find((paint) => paint.style === "stripes" || paint.style === "bands");
    root.style.setProperty("--control-edge", edge ? edge.color : "transparent");
    applyButtonWeights(buttons);
    if (simple) {
      const root = document.documentElement;
      for (const key of Object.keys(root.dataset)) {
        if (/^w(Primary|Support|Quiet)/.test(key)) delete root.dataset[key];
      }
      root.style.setProperty("--nav-bg", "color-mix(in oklch, var(--color-accent) 18%, var(--color-surface))");
      root.style.setProperty("--nav-ink", "var(--color-text)");
    }
  }, [theme, paints, buttons, simple, palette, stage, lampTint]);

  useEffect(() => {
    let cancel = false;
    void syncUnlockedThemes(user).then((ids) => {
      if (cancel) return;
      setUnlocked(ids);
      setThemeState((current) => {
        const want = pending.current;
        if (ids.includes(want)) return want;
        return ids.includes(current) ? current : STARTER_THEME;
      });
    });
    return () => {
      cancel = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setStudioReady(true);
      return;
    }
    let cancel = false;
    setStudioReady(false);
    void loadPaintStudio(user.id).then((remote) => {
      if (cancel) return;
      if (remote) {
        if (remote.recipe.length) {
          setRecipe(remote.recipe);
          setBalancedState(remote.balanced);
          setRotationState(((remote.rotation % 360) + 360) % 360);
          setPeekState(remote.peek);
        }
        if (remote.buttons) setButtonsState(readButtonWeights(remote.buttons));
        if (Object.keys(remote.buttonLabels).length) setButtonLabels(remote.buttonLabels);
        if (remote.labelMode) setLabelModeState(true);
        if (remote.presets) setPresets(remote.presets);
        if (remote.lampTint) setLampTintState(remote.lampTint);
        if (remote.simple) setSimpleState(true);
        setSimpleDesignState(remote.simpleDesign);
        setSimpleMotionState(remote.simpleMotion);
        setSimpleSlotsState(readSimpleSlots(remote.simpleSlots, themeById(theme).colors.length || 5, remote.simpleMotion));
        setThemeScopeState(remote.themeScope);
        if (remote.deckOverride) setDeckOverrideState(true);
      }
      setStudioReady(true);
    });
    return () => {
      cancel = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !studioReady) return;
    const timer = window.setTimeout(() => {
      void savePaintStudio(user.id, { recipe, balanced, rotation, peek, buttons, presets, lampTint, buttonLabels, labelMode, simple, simpleDesign, simpleMotion, simpleSlots, themeScope, deckOverride });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [user, studioReady, recipe, balanced, rotation, peek, buttons, presets, lampTint, buttonLabels, labelMode, simple, simpleDesign, simpleMotion, simpleSlots, themeScope, deckOverride]);

  useEffect(() => {
    const root = document.documentElement;
    if (!peek) {
      delete root.dataset.adjusting;
      return;
    }
    const down = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-paint-controls] input[type='range']")) root.dataset.adjusting = "1";
    };
    const up = () => {
      delete root.dataset.adjusting;
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      delete root.dataset.adjusting;
    };
  }, [peek]);

  const savePaints = useCallback((next: ColorPaint[]) => {
    setRecipe((current) => {
      const copy = current.slice();
      next.forEach((paint, index) => {
        copy[index] = paint;
      });
      return copy;
    });
  }, []);

  const setTheme = useCallback((next: AppThemeId) => {
    if (!isAppTheme(next) || !unlocked.includes(next)) return;
    const slots = autoSlots(themeById(next).colors.length);
    pending.current = next;
    setThemeState(next);
    setSimpleSlotsState(slots);
    setButtonsState(curatedWeights(slots));
  }, [unlocked]);

  const toggleTheme = useCallback(() => {
    setTheme(STARTER_THEME);
  }, [setTheme]);

  const setMode = useCallback((next: AppMode) => {
    setModeState(next);
  }, []);

  const setStage = useCallback((next: number) => {
    setStageState(Math.round(Math.min(STAGES.length - 1, Math.max(0, next))));
  }, []);

  const setLampTint = useCallback((tint: LampTintId) => {
    setLampTintState(readLampTint(tint));
  }, []);

  const setPaintStyle = useCallback((index: number, style: PaintStyle) => {
    if (!unlockedStyles.includes(style)) return;
    savePaints(paints.map((paint, item) => (item === index ? { ...paint, style } : paint)));
  }, [paints, savePaints, unlockedStyles]);

  const setPaintWeight = useCallback((index: number, weight: number) => {
    savePaints(withWeight(paints, index, weight));
  }, [paints, savePaints]);

  const setPaintLength = useCallback((index: number, length: number) => {
    savePaints(paints.map((paint, item) => (item === index ? { ...paint, length, fine: true } : paint)));
  }, [paints, savePaints]);

  const setPaintOpacity = useCallback((index: number, opacity: number) => {
    savePaints(paints.map((paint, item) => (item === index ? { ...paint, opacity, fine: true } : paint)));
  }, [paints, savePaints]);

  const setPaintAim = useCallback((index: number, aim: number) => {
    if (balanced && basePaints.length > 0) {
      const step = 360 / basePaints.length;
      setRotationState(((aim - index * step) % 360 + 360) % 360);
      return;
    }
    savePaints(paints.map((paint, item) => (item === index ? { ...paint, aim, fine: true } : paint)));
  }, [balanced, basePaints.length, paints, savePaints]);

  const setPaintReach = useCallback((index: number, reach: number) => {
    savePaints(paints.map((paint, item) => (item === index ? { ...paint, reach, fine: true } : paint)));
  }, [paints, savePaints]);

  const setAllStyle = useCallback((style: PaintStyle) => {
    if (!unlockedStyles.includes(style)) return;
    savePaints(paints.map((paint) => ({ ...paint, style })));
  }, [paints, savePaints, unlockedStyles]);

  const setAllWeight = useCallback((weight: number) => {
    savePaints(sameWeight(paints, weight));
  }, [paints, savePaints]);

  const setAllLength = useCallback((length: number) => {
    savePaints(sameLength(paints, length));
  }, [paints, savePaints]);

  const setAllReach = useCallback((reach: number) => {
    savePaints(paints.map((paint) => ({ ...paint, reach, fine: true })));
  }, [paints, savePaints]);

  const setAllOpacity = useCallback((opacity: number) => {
    savePaints(sameOpacity(paints, opacity));
  }, [paints, savePaints]);

  const setBalanced = useCallback((on: boolean) => {
    if (on) setRotationState(basePaints[0]?.aim ?? 0);
    setBalancedState(on);
    if (!on) savePaints(paints);
  }, [basePaints, paints, savePaints]);

  const setRotation = useCallback((next: number) => {
    setRotationState(((next % 360) + 360) % 360);
  }, []);

  const setPeek = useCallback((on: boolean) => {
    setPeekState(on);
  }, []);

  const setButtons = useCallback((weights: ButtonWeights) => {
    setButtonsState(readButtonWeights(weights));
  }, []);

  const setLabelMode = useCallback((on: boolean) => {
    setLabelModeState(on);
  }, []);

  const setButtonLabel = useCallback((key: string, level: ButtonLevel | null) => {
    setButtonLabels((current) => {
      const next = { ...current };
      if (level) next[key] = level;
      else delete next[key];
      return next;
    });
  }, []);

  const setSimple = useCallback((on: boolean) => {
    setSimpleState(on);
  }, []);

  const setSimpleDesign = useCallback((design: SimpleDesign) => {
    setSimpleDesignState(design);
  }, []);

  const setThemeScope = useCallback((scope: ThemeScope) => {
    setThemeScopeState(scope);
  }, []);

  const setDeckOverride = useCallback((on: boolean) => {
    setDeckOverrideState(on);
  }, []);

  const setDeckColors = useCallback((colors: string[] | null) => {
    setDeckColorsState(colors);
  }, []);

  const setSimpleMotion = useCallback((motion: SimpleMotion) => {
    setSimpleMotionState(motion);
  }, []);

  const setSimpleSlot = useCallback((index: number, choice: SlotChoice) => {
    setSimpleSlotsState((current) => {
      const next = [...current] as SimpleSlots;
      if (index < 0 || index > 4) return current;
      if (choice === "standard" && index > 1) return current;
      next[index] = choice;
      return next;
    });
  }, []);

  const savePreset = useCallback((name: string, kind: PresetKind) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const preset: PaintPreset = {
      id: crypto.randomUUID(),
      name: trimmed,
      kind,
      theme,
      mode,
      stage,
      lampTint,
      recipe,
      balanced,
      rotation,
      peek,
      buttons,
    };
    setPresets((current) => [preset, ...current.filter((item) => !(item.name === trimmed && item.kind === kind))].slice(0, 24));
  }, [theme, mode, stage, lampTint, recipe, balanced, rotation, peek, buttons]);

  const applyPreset = useCallback((id: string) => {
    const preset = presets.find((item) => item.id === id);
    if (!preset) return;
    const kind = preset.kind ?? "combined";
    if (kind !== "button") {
      setRecipe(preset.recipe);
      setBalancedState(preset.balanced);
      setRotationState(preset.rotation);
      setPeekState(preset.peek);
      setModeState(preset.mode);
      setStageState(preset.stage);
      if (preset.lampTint) setLampTintState(readLampTint(preset.lampTint));
      if (isAppTheme(preset.theme) && unlocked.includes(preset.theme)) {
        pending.current = preset.theme;
        setThemeState(preset.theme);
      }
    }
    if (kind !== "background") setButtonsState(readButtonWeights(preset.buttons));
  }, [presets, unlocked]);

  const removePreset = useCallback((id: string) => {
    setPresets((current) => current.filter((item) => item.id !== id));
  }, []);

  const unlockedRef = useRef(unlockedStyles);
  unlockedRef.current = unlockedStyles;

  const movePaint = useCallback((from: number, to: number) => {
    setRecipe((current) => {
      const base = reconcile(themeById(theme).colors, current, unlockedRef.current);
      if (from === to || from < 0 || to < 0 || from >= base.length || to >= base.length) return current;
      const next = base.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      const copy = current.slice();
      next.forEach((paint, index) => {
        copy[index] = paint;
      });
      return copy;
    });
  }, [theme]);

  const setSkyNav = useCallback((on: boolean) => {
    setModeState(on ? "sky" : "standard");
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      mode,
      setMode,
      stage,
      setStage,
      lampTint,
      setLampTint,
      paints,
      artwork: simple || themeScope === "buttons" || themeScope === "neither" ? [] : composeArtwork(paints, mode === "sky" ? strength * 0.7 : strength),
      setPaintStyle,
      setPaintWeight,
      setPaintLength,
      setPaintOpacity,
      setPaintAim,
      setPaintReach,
      setAllStyle,
      setAllWeight,
      setAllLength,
      setAllReach,
      setAllOpacity,
      movePaint,
      balanced,
      setBalanced,
      rotation,
      setRotation,
      peek,
      setPeek,
      buttons,
      setButtons,
      presets,
      savePreset,
      applyPreset,
      removePreset,
      unlocked,
      unlockedStyles,
      skyNav: mode === "sky",
      setSkyNav,
      labelMode,
      setLabelMode,
      buttonLabels,
      setButtonLabel,
      simple,
      setSimple,
      simpleDesign,
      setSimpleDesign,
      simpleMotion,
      setSimpleMotion,
      simpleSlots,
      setSimpleSlot,
      themeScope,
      setThemeScope,
      deckOverride,
      setDeckOverride,
      setDeckColors,
      activeColors: palette ?? themeById(theme).colors,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      mode,
      setMode,
      stage,
      setStage,
      lampTint,
      setLampTint,
      paints,
      strength,
      setPaintStyle,
      setPaintWeight,
      setPaintLength,
      setPaintOpacity,
      setPaintAim,
      setPaintReach,
      setAllStyle,
      setAllWeight,
      setAllLength,
      setAllReach,
      setAllOpacity,
      movePaint,
      balanced,
      setBalanced,
      rotation,
      setRotation,
      peek,
      setPeek,
      buttons,
      setButtons,
      presets,
      savePreset,
      applyPreset,
      removePreset,
      unlocked,
      unlockedStyles,
      setSkyNav,
      labelMode,
      setLabelMode,
      buttonLabels,
      setButtonLabel,
      simple,
      setSimple,
      simpleDesign,
      setSimpleDesign,
      simpleMotion,
      setSimpleMotion,
      simpleSlots,
      setSimpleSlot,
      themeScope,
      setThemeScope,
      deckOverride,
      setDeckOverride,
      setDeckColors,
      palette,
    ]
  );

  const labelValue = useMemo(
    () => ({
      labelMode: owner && labelMode,
      labels: owner ? buttonLabels : {},
      setButtonLabel,
    }),
    [owner, labelMode, buttonLabels, setButtonLabel]
  );

  return (
    <ThemeContext.Provider value={value}>
      <ButtonLabelContext.Provider value={labelValue}>{children}</ButtonLabelContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

export function useButtonLabels() {
  const ctx = useContext(ButtonLabelContext);
  if (!ctx) throw new Error("useButtonLabels must be used within ThemeProvider");
  return ctx;
}
