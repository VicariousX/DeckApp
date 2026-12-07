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
import { applyAccent, type AccentTone } from "./accent";
import { syncUnlockedThemes } from "./unlocks";
import { isAppTheme, STARTER_THEME, themeById, THEME_IDS, type AppThemeId } from "./themes";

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
  lift: number;
  setLift: (lift: number) => void;
  unlocked: AppThemeId[];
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

function readLift(): number {
  try {
    const value = Number(localStorage.getItem(LIFT_KEY));
    if (Number.isFinite(value)) return Math.min(1, Math.max(0, value));
  } catch {
    /* ignore */
  }
  return 0.45;
}

function toneFor(mode: AppMode, lift: number): AccentTone {
  return mode === "light" || (mode === "traditional" && lift >= 0.55) ? "light" : "dark";
}

function applyTheme(theme: AppThemeId, tone: AccentTone) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  for (const id of THEME_IDS) root.classList.remove(`theme-${id}`);
  root.classList.add(`theme-${theme}`);
  applyAccent(themeById(theme), tone);
}

function applyMode(mode: AppMode, lift: number) {
  const root = document.documentElement;
  root.dataset.mode = mode;
  root.dataset.tone = toneFor(mode, lift);
  root.dataset.skynav = mode === "sky" ? "on" : "off";
  root.style.setProperty("--mode-lift", lift.toFixed(3));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pending = useRef(readStoredTheme());
  const [theme, setThemeState] = useState<AppThemeId>(STARTER_THEME);
  const [mode, setModeState] = useState<AppMode>(readMode);
  const [lift, setLiftState] = useState(readLift);
  const [unlocked, setUnlocked] = useState<AppThemeId[]>([STARTER_THEME]);
  const tone = toneFor(mode, lift);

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

  useEffect(() => {
    applyTheme(theme, tone);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme, tone]);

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
    setTheme(theme === STARTER_THEME ? STARTER_THEME : STARTER_THEME);
  }, [setTheme, theme]);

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
      unlocked,
      skyNav: mode === "sky",
      setSkyNav,
    }),
    [theme, setTheme, toggleTheme, mode, setMode, lift, setLift, unlocked, setSkyNav]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
