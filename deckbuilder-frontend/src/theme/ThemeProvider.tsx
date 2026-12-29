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
import { isProxyAdmin } from "../lib/proxyAdmin";
import { keepTrying } from "../lib/retry";
import { applyLook } from "./applyLook";
import type { ButtonLabelMap } from "./buttonLabels";
import type { BackgroundId } from "./background";
import { DEFAULT_FINISH, fromOldButtons, type ButtonDesign, type ButtonType, type LogoShape, type PanelEffect, type Shape } from "./buttons";
import { changeTheme, DEFAULT_LOOK, slotsFor, type Look } from "./look";
import { LookStore } from "./lookStore";
import { PRESET_LIMIT, type PaintPreset } from "./presets";
import { DEFAULT_SCENE, type Scene } from "./scene";
import { autoSlots, onButtons, PLAIN_SLOTS, scopeOf, type SimpleSlots, type SlotChoice } from "./simple";
import { readLampTint, STAGES } from "./stages";
import { isAppTheme, STARTER_THEME, themeById, type AppThemeId } from "./themes";
import { claimThemes, type ClaimResult, type ClaimableDeck } from "./deckUnlocks";
import { syncUnlockedThemes } from "./unlocks";

type Setters = {
  setTheme: (theme: AppThemeId) => void;
  setBackground: (background: BackgroundId) => void;
  setStage: (stage: number) => void;
  setLampTint: (tint: Look["lampTint"]) => void;
  setScene: (scene: Scene) => void;
  setShape: (shape: Shape) => void;
  setLogoShape: (shape: LogoShape) => void;
  setLogoPair: (on: boolean) => void;
  setPanels: (panels: PanelEffect[]) => void;
  setButtonType: (type: ButtonType, change: Partial<ButtonDesign>) => void;
  setLabelMode: (on: boolean) => void;
  setButtonLabel: (key: string, level: ButtonType | null) => void;
  setSimpleSlot: (index: number, choice: SlotChoice) => void;
  setThemeScope: (scope: Look["themeScope"]) => void;
  setDeckOverride: (on: boolean) => void;
  /** Back to how the theme looks by itself. The light level, saved looks and edited buttons are kept. */
  resetLook: () => void;
  savePreset: (name: string) => void;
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
  setButtonLabel: (key: string, level: ButtonType | null) => void;
};

const ButtonLabelContext = createContext<ButtonLabelContextValue | null>(null);

/** These are always saved together, as an account from before gets all of them from what it had. */
const finishOf = ({ shape, logoShape, logoPair, panels, buttonTypes }: Look) => ({ shape, logoShape, logoPair, panels, buttonTypes });

function makeSetters(store: LookStore, unlocked: AppThemeId[], colors: string[]): Setters {
  const set = (change: Partial<Look>) => store.update(change);
  return {
    setTheme(theme) {
      if (isAppTheme(theme) && unlocked.includes(theme)) store.update((look) => changeTheme(look, theme));
    },
    setBackground(id) {
      store.update((look) => {
        if (id === "map") return { mode: "sky", backdrop: look.backdrop };
        if (id === "plain") return { mode: "standard", backdrop: "plain" };
        const moving = id === "flow" || id === "embers";
        return {
          mode: "standard",
          backdrop: moving ? id : "scene",
          scene: moving ? look.scene : { ...look.scene, style: id },
          // Picking a background is asking to see it.
          themeScope: scopeOf(onButtons(look.themeScope), true),
        };
      });
    },
    setStage: (stage) => set({ stage: Math.round(Math.min(STAGES.length - 1, Math.max(0, stage))) }),
    setLampTint: (tint) => set({ lampTint: readLampTint(tint) }),
    setScene: (scene) => store.update((look) => ({ scene, backdrop: look.backdrop })),
    setShape: (shape) => store.update((look) => ({ ...finishOf(look), shape })),
    setLogoShape: (logoShape) => store.update((look) => ({ ...finishOf(look), logoShape })),
    setLogoPair: (logoPair) => store.update((look) => ({ ...finishOf(look), logoPair })),
    setPanels: (panels) => store.update((look) => ({ ...finishOf(look), panels })),
    setButtonType: (type, change) =>
      store.update((look) => {
        const { buttonTypes, ...rest } = finishOf(look);
        return { ...rest, buttonTypes: { ...buttonTypes, [type]: { ...buttonTypes[type], ...change } } };
      }),
    setLabelMode: (labelMode) => set({ labelMode }),
    setButtonLabel(key, level) {
      store.update((look) => {
        const buttonLabels = { ...look.buttonLabels };
        if (level) buttonLabels[key] = level;
        else delete buttonLabels[key];
        return { buttonLabels };
      });
    },
    setSimpleSlot(index, choice) {
      if (index < 0 || index > 4 || (choice === "standard" && index >= PLAIN_SLOTS)) return;
      store.update((look) => ({
        simpleSlots: slotsFor(look, colors).map((slot, item) => (item === index ? choice : slot)) as SimpleSlots,
      }));
    },
    setThemeScope: (themeScope) => set({ themeScope }),
    setDeckOverride: (deckOverride) => set({ deckOverride }),
    resetLook() {
      store.update((look) => ({
        mode: "standard",
        backdrop: DEFAULT_LOOK.backdrop,
        scene: DEFAULT_SCENE,
        ...DEFAULT_FINISH,
        simpleSlots: autoSlots(themeById(look.theme).colors.length),
        themeScope: "both",
      }));
    },
    savePreset(name) {
      const trimmed = name.trim();
      if (!trimmed) return;
      store.update((look) => {
        const { presets, theme, mode, stage, lampTint, scene } = look;
        const slots = slotsFor(look, colors);
        const preset: PaintPreset = {
          id: crypto.randomUUID(),
          name: trimmed,
          kind: "combined",
          theme,
          mode,
          stage,
          lampTint,
          scene,
          recipe: [],
          more: { backdrop: look.backdrop, ...finishOf(look), slots, scope: look.themeScope },
        };
        const others = presets.filter((item) => item.name !== trimmed);
        return { presets: [preset, ...others].slice(0, PRESET_LIMIT) };
      });
    },
    applyPreset(id) {
      store.update((look) => {
        const preset = look.presets.find((item) => item.id === id);
        if (!preset) return {};
        const theme = isAppTheme(preset.theme) && unlocked.includes(preset.theme) ? { theme: preset.theme } : {};
        const light = { stage: preset.stage, ...(preset.lampTint ? { lampTint: preset.lampTint } : {}) };
        if (preset.more) {
          const { slots, scope, ...rest } = preset.more;
          return {
            ...theme,
            ...light,
            mode: preset.mode,
            scene: preset.scene,
            ...rest,
            simpleSlots: slots,
            themeScope: scope,
          };
        }
        if (preset.simple) {
          const { design, slots, scope } = preset.simple;
          return {
            ...theme,
            ...light,
            mode: "standard",
            backdrop: design === "blank" ? "plain" : design === "flow" ? "flow" : "scene",
            scene: DEFAULT_SCENE,
            ...DEFAULT_FINISH,
            simpleSlots: slots,
            themeScope: scope,
          };
        }
        const old = fromOldButtons(preset.buttons);
        return {
          ...(preset.kind === "button" ? {} : { ...theme, ...light, mode: preset.mode, backdrop: "scene" as const, scene: preset.scene }),
          ...(preset.kind === "background" ? {} : { ...old, panels: look.panels }),
        };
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
function usePeek() {
  useEffect(() => {
    const root = document.documentElement;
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
  }, []);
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
  useLayoutEffect(() => {
    applyLook({ ...look, simpleSlots }, theme, activeColors);
  }, [look, simpleSlots, theme, activeColors]);
  usePeek();

  const setters = useMemo(() => makeSetters(store, unlocked, activeColors), [store, unlocked, activeColors]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...look,
      theme,
      simpleSlots,
      ...setters,
      unlocked,
      claimFrom,
      skyNav: look.mode === "sky",
      activeColors,
      setDeckColors,
      saveError,
    }),
    [look, theme, simpleSlots, setters, unlocked, claimFrom, activeColors, saveError]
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
