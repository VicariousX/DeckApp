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
import { ensureContrast } from "./contrast";
import {
  composeArtwork,
  isPaintStyle,
  PAINT_STYLES,
  reconcile,
  sameLength,
  sameWeight,
  starterStyles,
  withWeight,
  type Artwork,
  type ColorPaint,
  type PaintStyle,
} from "./paint";
import { STAGES, stageFromLift } from "./stages";
import { syncUnlockedThemes } from "./unlocks";
import { isAppTheme, STARTER_THEME, themeById, THEME_IDS, type AppThemeId } from "./themes";

const STORAGE_KEY = "deckapp-theme";
const MODE_KEY = "deckapp-mode";
const STAGE_KEY = "deckapp-stage";
const PAINT_KEY = "deckapp-paints";
const SKY_KEY = "deckapp-skynav.v2";

export type AppMode = "standard" | "sky";

type ThemeContextValue = {
  theme: AppThemeId;
  setTheme: (theme: AppThemeId) => void;
  toggleTheme: () => void;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  stage: number;
  setStage: (stage: number) => void;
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
  movePaint: (from: number, to: number) => void;
  unlocked: AppThemeId[];
  unlockedStyles: PaintStyle[];
  skyNav: boolean;
  setSkyNav: (on: boolean) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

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

function readStore(): Record<string, ColorPaint[]> {
  try {
    const parsed = JSON.parse(localStorage.getItem(PAINT_KEY) || "{}") as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const store: Record<string, ColorPaint[]> = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (!Array.isArray(value)) continue;
      const paints = value.filter((item): item is ColorPaint => {
        if (!item || typeof item !== "object") return false;
        const paint = item as ColorPaint;
        return typeof paint.color === "string" && isPaintStyle(paint.style);
      });
      if (paints.length) store[id] = paints;
    }
    return store;
  } catch {
    return {};
  }
}

function applyStage(mode: AppMode, index: number, theme: AppThemeId) {
  const root = document.documentElement;
  const stage = STAGES[index] ?? STAGES[0];
  const tone: AccentTone = stage.tone;
  root.dataset.mode = mode;
  root.dataset.stage = stage.id;
  root.dataset.tone = tone;
  root.dataset.skynav = mode === "sky" ? "on" : "off";
  root.style.setProperty("--color-bg", stage.bg);
  root.style.setProperty("--color-surface", stage.surface);
  root.style.setProperty("--color-surface-alt", stage.surfaceAlt);
  root.style.setProperty("--color-surface-highlight", stage.highlight);
  root.style.setProperty("--color-border", stage.border);
  root.style.setProperty("--color-border-strong", stage.borderStrong);
  root.style.setProperty("--color-text", stage.text);
  root.style.setProperty("--color-text-muted", stage.muted);
  root.style.setProperty("--mid-strength", String(mode === "sky" ? stage.mid * 0.45 : stage.mid));
  const accent = applyAccent(themeById(theme), tone);
  ensureContrast(stage, accent);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pending = useRef(readStoredTheme());
  const [theme, setThemeState] = useState<AppThemeId>(STARTER_THEME);
  const [mode, setModeState] = useState<AppMode>(readMode);
  const [stage, setStageState] = useState(readStage);
  const [store, setStore] = useState<Record<string, ColorPaint[]>>(readStore);
  const [unlocked, setUnlocked] = useState<AppThemeId[]>([STARTER_THEME]);
  const owner = isProxyAdmin(user);
  const unlockedStyles = useMemo(
    () => (owner ? PAINT_STYLES.map((item) => item.id) : starterStyles()),
    [owner]
  );
  const paints = useMemo(
    () => reconcile(themeById(theme).colors, store[theme], unlockedStyles),
    [theme, store, unlockedStyles]
  );
  const strength = 0.78 + (STAGES[stage]?.mid ?? 1) * 0.22;

  useEffect(() => {
    applyStage(mode, stage, theme);
    try {
      localStorage.setItem(MODE_KEY, mode);
      localStorage.setItem(STAGE_KEY, String(stage));
      localStorage.setItem(PAINT_KEY, JSON.stringify(store));
      localStorage.setItem(SKY_KEY, mode === "sky" ? "on" : "off");
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [mode, stage, theme, store]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    for (const id of THEME_IDS) root.classList.remove(`theme-${id}`);
    root.classList.add(`theme-${theme}`);
    const edge = paints.find((paint) => paint.style === "stripes" || paint.style === "bands");
    root.style.setProperty("--control-edge", edge ? edge.color : "transparent");
  }, [theme, paints]);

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

  const savePaints = useCallback((next: ColorPaint[]) => {
    setStore((current) => ({ ...current, [theme]: next }));
  }, [theme]);

  const setTheme = useCallback((next: AppThemeId) => {
    if (!isAppTheme(next) || !unlocked.includes(next)) return;
    pending.current = next;
    setThemeState(next);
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
    savePaints(paints.map((paint, item) => (item === index ? { ...paint, aim, fine: true } : paint)));
  }, [paints, savePaints]);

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

  const unlockedRef = useRef(unlockedStyles);
  unlockedRef.current = unlockedStyles;

  const movePaint = useCallback((from: number, to: number) => {
    setStore((current) => {
      const base = reconcile(themeById(theme).colors, current[theme], unlockedRef.current);
      if (from === to || from < 0 || to < 0 || from >= base.length || to >= base.length) return current;
      const next = base.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...current, [theme]: next };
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
      paints,
      artwork: composeArtwork(paints, mode === "sky" ? strength * 0.7 : strength),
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
      movePaint,
      unlocked,
      unlockedStyles,
      skyNav: mode === "sky",
      setSkyNav,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      mode,
      setMode,
      stage,
      setStage,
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
      movePaint,
      unlocked,
      unlockedStyles,
      setSkyNav,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
