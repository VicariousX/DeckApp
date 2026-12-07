import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { isAppTheme, type AppThemeId, THEME_IDS } from "./themes";

const STORAGE_KEY = "deckapp-theme";
const MODE_KEY = "deckapp-mode";
const LIFT_KEY = "deckapp-mode-lift";
const SKY_KEY = "deckapp-skynav.v2";

export type AppMode = "dark" | "light" | "traditional" | "sky";

type ThemeContextValue = {
  theme: AppThemeId;
  setTheme: (theme: AppThemeId) => void;
  toggleTheme: () => void;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  /** 0 is the dark base, 1 is the light base. Used by traditional mode. */
  lift: number;
  setLift: (lift: number) => void;
  /** True while Sky mode is on. Kept so existing page transitions still follow it. */
  skyNav: boolean;
  setSkyNav: (on: boolean) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): AppThemeId {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (isAppTheme(v)) return v;
  } catch {
    /* ignore */
  }
  return "arcane";
}

function isMode(v: string | null): v is AppMode {
  return v === "dark" || v === "light" || v === "traditional" || v === "sky";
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

function readLift(): number {
  try {
    const n = Number(localStorage.getItem(LIFT_KEY));
    if (Number.isFinite(n)) return Math.min(1, Math.max(0, n));
  } catch {
    /* ignore */
  }
  return 0.45;
}

function applyTheme(theme: AppThemeId) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  for (const id of THEME_IDS) root.classList.remove(`theme-${id}`);
  root.classList.add(`theme-${theme}`);
}

function applyMode(mode: AppMode, lift: number) {
  const root = document.documentElement;
  root.dataset.mode = mode;
  root.dataset.tone = mode === "light" || (mode === "traditional" && lift >= 0.55) ? "light" : "dark";
  root.dataset.skynav = mode === "sky" ? "on" : "off";
  root.style.setProperty("--mode-lift", lift.toFixed(3));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppThemeId>(() => {
    if (typeof document !== "undefined") {
      const initial = readStoredTheme();
      const mode = readMode();
      const lift = readLift();
      applyTheme(initial);
      applyMode(mode, lift);
      return initial;
    }
    return "arcane";
  });
  const [mode, setModeState] = useState<AppMode>(readMode);
  const [lift, setLiftState] = useState(readLift);

  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    applyMode(mode, lift);
    try {
      localStorage.setItem(MODE_KEY, mode);
      localStorage.setItem(LIFT_KEY, String(lift));
      localStorage.setItem(SKY_KEY, mode === "sky" ? "on" : "off");
    } catch {
      /* ignore */
    }
  }, [mode, lift]);

  const setTheme = useCallback((next: AppThemeId) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((t) => (t === "premium" ? "arcane" : "premium"));
  }, []);

  const setMode = useCallback((next: AppMode) => {
    setModeState(next);
  }, []);

  const setLift = useCallback((next: number) => {
    setLiftState(Math.min(1, Math.max(0, next)));
  }, []);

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
      lift,
      setLift,
      skyNav: mode === "sky",
      setSkyNav,
    }),
    [theme, setTheme, toggleTheme, mode, setMode, lift, setLift, setSkyNav]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
