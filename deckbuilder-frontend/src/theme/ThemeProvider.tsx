import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useAuth } from "../auth/AuthProvider";
import type { ButtonLevel } from "../components/Button";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { keepTrying } from "../lib/retry";
import { applyLook } from "./applyLook";
import type { ButtonLabelMap } from "./buttonLabels";
import { readButtonWeights } from "./buttons";
import { buttonsFor, changeTheme, slotsFor, type AppMode, type Look } from "./look";
import { LookStore } from "./lookStore";
import { PRESET_LIMIT, type PaintPreset, type PresetKind } from "./presets";
import type { Scene } from "./scene";
import type { SimpleSlots, SlotChoice } from "./simple";
import { readLampTint, STAGES } from "./stages";
import { isAppTheme, STARTER_THEME, themeById, type AppThemeId } from "./themes";
import { claimThemes, type ClaimResult, type ClaimableDeck } from "./deckUnlocks";
import { syncUnlockedThemes } from "./unlocks";

type Setters = {
  setTheme: (theme: AppThemeId) => void;
  setMode: (mode: AppMode) => void;
  setStage: (stage: number) => void;
  setLampTint: (tint: Look["lampTint"]) => void;
  setPeek: (on: boolean) => void;
  setScene: (scene: Scene) => void;
  setButtons: (weights: Look["buttons"]) => void;
  setLabelMode: (on: boolean) => void;
  setButtonLabel: (key: string, level: ButtonLevel | null) => void;
  setSimple: (on: boolean) => void;
  setSimpleDesign: (design: Look["simpleDesign"]) => void;
  setSimpleMotion: (motion: Look["simpleMotion"]) => void;
  setSimpleSlot: (index: number, choice: SlotChoice) => void;
  setThemeScope: (scope: Look["themeScope"]) => void;
  setDeckOverride: (on: boolean) => void;
  savePreset: (name: string, kind: PresetKind) => void;
  applyPreset: (id: string) => void;
  removePreset: (id: string) => void;
};

type ThemeContextValue = Look &
  Setters & {
    unlocked: AppThemeId[];
    /** Unlock the themes these completed decks have earned. Leave the decks out to check all of them. */
    claimFrom: (decks?: ClaimableDeck[]) => Promise<ClaimResult>;
    skyNav: boolean;
    activeColors: string[];
    setDeckColors: (colors: string[] | null) => void;
    /** Changes are waiting because the account can't be reached. */
    saveError: string | null;
  };

const ThemeContext = createContext<ThemeContextValue | null>(null);

type ButtonLabelContextValue = {
  labelMode: boolean;
  labels: ButtonLabelMap;
  setButtonLabel: (key: string, level: ButtonLevel | null) => void;
};

const ButtonLabelContext = createContext<ButtonLabelContextValue | null>(null);

function makeSetters(store: LookStore, unlocked: AppThemeId[], colors: string[]): Setters {
  const set = (change: Partial<Look>) => store.update(change);
  return {
    setTheme(theme) {
      if (isAppTheme(theme) && unlocked.includes(theme)) store.update((look) => changeTheme(look, theme));
    },
    setMode: (mode) => set({ mode }),
    setStage: (stage) => set({ stage: Math.round(Math.min(STAGES.length - 1, Math.max(0, stage))) }),
    setLampTint: (tint) => set({ lampTint: readLampTint(tint) }),
    setPeek: (peek) => set({ peek }),
    setScene: (scene) => set({ scene }),
    setButtons: (weights) => set({ buttons: readButtonWeights(weights) }),
    setLabelMode: (labelMode) => set({ labelMode }),
    setButtonLabel(key, level) {
      store.update((look) => {
        const buttonLabels = { ...look.buttonLabels };
        if (level) buttonLabels[key] = level;
        else delete buttonLabels[key];
        return { buttonLabels };
      });
    },
    setSimple: (simple) => set({ simple }),
    setSimpleDesign: (simpleDesign) => set({ simpleDesign }),
    setSimpleMotion: (simpleMotion) => set({ simpleMotion }),
    setSimpleSlot(index, choice) {
      if (index < 0 || index > 4 || (choice === "standard" && index > 1)) return;
      store.update((look) => ({
        simpleSlots: slotsFor(look, colors).map((slot, item) => (item === index ? choice : slot)) as SimpleSlots,
      }));
    },
    setThemeScope: (themeScope) => set({ themeScope }),
    setDeckOverride: (deckOverride) => set({ deckOverride }),
    savePreset(name, kind) {
      const trimmed = name.trim();
      if (!trimmed) return;
      store.update((look) => {
        const { presets, theme, mode, stage, lampTint, scene, peek } = look;
        const slots = slotsFor(look, colors);
        const preset: PaintPreset = {
          id: crypto.randomUUID(),
          name: trimmed,
          kind,
          theme,
          mode,
          stage,
          lampTint,
          scene,
          recipe: [],
          peek,
          buttons: buttonsFor(look, slots),
          ...(look.simple ? { simple: { design: look.simpleDesign, slots, scope: look.themeScope } } : {}),
        };
        const others = presets.filter(
          (item) => !(item.name === trimmed && item.kind === kind && !item.simple === !preset.simple)
        );
        return { presets: [preset, ...others].slice(0, PRESET_LIMIT) };
      });
    },
    applyPreset(id) {
      store.update((look) => {
        const preset = look.presets.find((item) => item.id === id);
        if (!preset) return {};
        const known = isAppTheme(preset.theme) && unlocked.includes(preset.theme);
        if (preset.simple) {
          return {
            simple: true,
            simpleDesign: preset.simple.design,
            simpleSlots: preset.simple.slots,
            themeScope: preset.simple.scope,
            stage: preset.stage,
            ...(preset.lampTint ? { lampTint: preset.lampTint } : {}),
            ...(known ? { theme: preset.theme } : {}),
          };
        }
        const change: Partial<Look> = { simple: false };
        if (preset.kind !== "button") {
          change.scene = preset.scene;
          change.peek = preset.peek;
          change.mode = preset.mode;
          change.stage = preset.stage;
          if (preset.lampTint) change.lampTint = preset.lampTint;
          if (known) change.theme = preset.theme;
        }
        if (preset.kind !== "background") change.buttons = readButtonWeights(preset.buttons);
        return change;
      });
    },
    removePreset(id) {
      store.update((look) => ({ presets: look.presets.filter((item) => item.id !== id) }));
    },
  };
}

/** Themes this person may use, or null until that is known, and the way to earn more. */
function useUnlockedThemes() {
  const { user, loading } = useAuth();
  const [known, setKnown] = useState<{ userId: string | undefined; ids: AppThemeId[] } | null>(null);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    const stop = keepTrying(async () => {
      const ids = await syncUnlockedThemes(user);
      if (ids && !cancelled) setKnown({ userId: user?.id, ids });
      return ids !== null;
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [user, loading]);

  const claimFrom = useCallback(
    async (decks?: ClaimableDeck[]) => {
      const result = await claimThemes(user, decks);
      const ids = result.unlocked;
      if (ids) setKnown((now) => (now && now.userId !== user?.id ? now : { userId: user?.id, ids }));
      return result;
    },
    [user]
  );

  return { known: known && known.userId === user?.id ? known.ids : null, claimFrom };
}

/** Dims the page around a background slider while it is dragged. */
function usePeek(peek: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (!peek) return;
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
      up();
    };
  }, [peek]);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [store] = useState(() => new LookStore());
  const { look, error: saveError } = useSyncExternalStore(store.subscribe, store.getState);
  const [deckColors, setDeckColors] = useState<string[] | null>(null);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!loading) store.setUser(userId);
  }, [store, userId, loading]);

  const { known, claimFrom } = useUnlockedThemes();
  // A choice that is locked right now is still the choice, so it comes back when it unlocks.
  const theme = known && !known.includes(look.theme) ? STARTER_THEME : look.theme;
  const unlocked = useMemo(() => known ?? [...new Set([STARTER_THEME, theme])], [known, theme]);

  const owner = isProxyAdmin(user);
  const activeColors = useMemo(
    () => (look.deckOverride && deckColors?.length ? deckColors : themeById(theme).colors),
    [look.deckOverride, deckColors, theme]
  );

  const simpleSlots = useMemo(() => slotsFor(look, activeColors), [look, activeColors]);
  const buttons = useMemo(() => buttonsFor(look, simpleSlots), [look, simpleSlots]);
  useLayoutEffect(() => {
    applyLook({ ...look, simpleSlots, buttons }, theme, activeColors);
  }, [look, simpleSlots, buttons, theme, activeColors]);
  usePeek(look.peek);

  const setters = useMemo(() => makeSetters(store, unlocked, activeColors), [store, unlocked, activeColors]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...look,
      theme,
      simpleSlots,
      buttons,
      ...setters,
      unlocked,
      claimFrom,
      skyNav: look.mode === "sky",
      activeColors,
      setDeckColors,
      saveError,
    }),
    [look, theme, simpleSlots, buttons, setters, unlocked, claimFrom, activeColors, saveError]
  );

  const { labelMode, buttonLabels } = look;
  const { setButtonLabel } = setters;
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
