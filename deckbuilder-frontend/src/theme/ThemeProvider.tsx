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
import { DEFAULT_MIDS, isMidStyle, MID_SLOTS, MID_STYLES, starterMids, type MidStyle } from "./midground";
import { STAGES, stageFromLift } from "./stages";
import { syncUnlockedThemes } from "./unlocks";
import { isAppTheme, STARTER_THEME, themeById, THEME_IDS, type AppThemeId } from "./themes";

const STORAGE_KEY = "deckapp-theme";
const MODE_KEY = "deckapp-mode";
const STAGE_KEY = "deckapp-stage";
const MIDS_KEY = "deckapp-mids";
const SKY_KEY = "deckapp-skynav.v2";

export type AppMode = "dark" | "light" | "traditional" | "sky";

type ThemeContextValue = {
  theme: AppThemeId;
  setTheme: (theme: AppThemeId) => void;
  toggleTheme: () => void;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  stage: number;
  setStage: (stage: number) => void;
  mids: MidStyle[];
  setMid: (slot: number, style: MidStyle) => void;
  unlocked: AppThemeId[];
  unlockedMids: MidStyle[];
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
  return value === "dark" || value === "light" || value === "traditional" || value === "sky";
}

function readMode(): AppMode {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    if (isMode(stored)) return stored;
    if (localStorage.getItem(SKY_KEY) === "on") return "sky";
  } catch {
    /* ignore */
  }
  return "dark";
}

function readStage(mode: AppMode): number {
  if (mode === "dark") return 0;
  if (mode === "light") return STAGES.length - 1;
  try {
    const stored = Number(localStorage.getItem(STAGE_KEY));
    if (Number.isInteger(stored) && stored >= 0 && stored < STAGES.length) return stored;
    const lift = Number(localStorage.getItem("deckapp-mode-lift"));
    if (Number.isFinite(lift)) return stageFromLift(lift);
  } catch {
    /* ignore */
  }
  return 0;
}

function readMids(): MidStyle[] {
  try {
    const stored = localStorage.getItem(MIDS_KEY);
    if (!stored) return DEFAULT_MIDS;
    const parsed = JSON.parse(stored) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_MIDS;
    const next = parsed.filter((item): item is MidStyle => typeof item === "string" && isMidStyle(item));
    while (next.length < MID_SLOTS) next.push("none");
    return next.slice(0, MID_SLOTS);
  } catch {
    return DEFAULT_MIDS;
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
  const { user, loading } = useAuth();
  const pending = useRef(readStoredTheme());
  const initialMode = readMode();
  const [theme, setThemeState] = useState<AppThemeId>(STARTER_THEME);
  const [mode, setModeState] = useState<AppMode>(initialMode);
  const [stage, setStageState] = useState(() => readStage(initialMode));
  const [mids, setMids] = useState<MidStyle[]>(readMids);
  const [unlocked, setUnlocked] = useState<AppThemeId[]>([STARTER_THEME]);
  const owner = isProxyAdmin(user);
  const unlockedMids = useMemo(
    () => (owner ? MID_STYLES.map((item) => item.id) : starterMids()),
    [owner]
  );

  useEffect(() => {
    applyStage(mode, stage, theme);
    try {
      localStorage.setItem(MODE_KEY, mode);
      localStorage.setItem(STAGE_KEY, String(stage));
      localStorage.setItem(MIDS_KEY, JSON.stringify(mids));
      localStorage.setItem(SKY_KEY, mode === "sky" ? "on" : "off");
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [mode, stage, theme, mids]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    for (const id of THEME_IDS) root.classList.remove(`theme-${id}`);
    root.classList.add(`theme-${theme}`);
    root.dataset.echo = mids.includes("echo") ? "on" : "off";
    root.style.setProperty(
      "--control-edge",
      mids.includes("echo") ? "var(--color-accent-2)" : "transparent"
    );
  }, [theme, mids]);

  useEffect(() => {
    if (loading) return;
    setMids((current) => {
      const next = current.map((style) => (unlockedMids.includes(style) ? style : "none"));
      return next.every((style, index) => style === current[index]) ? current : next;
    });
  }, [loading, unlockedMids]);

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
    if (next === "dark") setStageState(0);
    if (next === "light") setStageState(STAGES.length - 1);
  }, []);

  const setStage = useCallback((next: number) => {
    const index = Math.round(Math.min(STAGES.length - 1, Math.max(0, next)));
    setStageState(index);
    setModeState((current) => (current === "sky" ? current : "traditional"));
  }, []);

  const setMid = useCallback((slot: number, style: MidStyle) => {
    if (!unlockedMids.includes(style)) return;
    setMids((current) => current.map((item, index) => (index === slot ? style : item)));
  }, [unlockedMids]);

  const setSkyNav = useCallback((on: boolean) => {
    setModeState((current) => (on ? "sky" : current === "sky" ? "dark" : current));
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
      mids,
      setMid,
      unlocked,
      unlockedMids,
      skyNav: mode === "sky",
      setSkyNav,
    }),
    [theme, setTheme, toggleTheme, mode, setMode, stage, setStage, mids, setMid, unlocked, unlockedMids, setSkyNav]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
