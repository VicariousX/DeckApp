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
import {
  composeArtwork,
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
import { PRESET_LIMIT, type PaintPreset, type PresetKind } from "./presets";
import type { SimpleSlots, SlotChoice } from "./simple";
import { readLampTint, STAGES } from "./stages";
import { isAppTheme, STARTER_THEME, themeById, type AppThemeId } from "./themes";
import { claimThemes, type ClaimResult, type ClaimableDeck } from "./deckUnlocks";
import { syncUnlockedThemes } from "./unlocks";

const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

type Setters = {
  setTheme: (theme: AppThemeId) => void;
  setMode: (mode: AppMode) => void;
  setStage: (stage: number) => void;
  setLampTint: (tint: Look["lampTint"]) => void;
  setPeek: (on: boolean) => void;
  setRotation: (rotation: number) => void;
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

type PaintSetters = {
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
  setBalanced: (on: boolean) => void;
};

type ThemeContextValue = Omit<Look, "recipe"> &
  Setters &
  PaintSetters & {
    paints: ColorPaint[];
    artwork: Artwork[];
    unlocked: AppThemeId[];
    /** Unlock the themes these completed decks have earned. Leave the decks out to check all of them. */
    claimFrom: (decks?: ClaimableDeck[]) => Promise<ClaimResult>;
    unlockedStyles: PaintStyle[];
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

function makeSetters(store: LookStore, unlocked: AppThemeId[], colorCount: number): Setters {
  const set = (change: Partial<Look>) => store.update(change);
  return {
    setTheme(theme) {
      if (isAppTheme(theme) && unlocked.includes(theme)) store.update((look) => changeTheme(look, theme));
    },
    setMode: (mode) => set({ mode }),
    setStage: (stage) => set({ stage: Math.round(Math.min(STAGES.length - 1, Math.max(0, stage))) }),
    setLampTint: (tint) => set({ lampTint: readLampTint(tint) }),
    setPeek: (peek) => set({ peek }),
    setRotation: (rotation) => set({ rotation: turn(rotation) }),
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
        simpleSlots: slotsFor(look, colorCount).map((slot, item) => (item === index ? choice : slot)) as SimpleSlots,
      }));
    },
    setThemeScope: (themeScope) => set({ themeScope }),
    setDeckOverride: (deckOverride) => set({ deckOverride }),
    savePreset(name, kind) {
      const trimmed = name.trim();
      if (!trimmed) return;
      store.update((look) => {
        const { presets, theme, mode, stage, lampTint, recipe, balanced, rotation, peek } = look;
        const slots = slotsFor(look, colorCount);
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
          change.recipe = preset.recipe;
          change.balanced = preset.balanced;
          change.rotation = preset.rotation;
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

function makePaintSetters(
  store: LookStore,
  paints: ColorPaint[],
  basePaints: ColorPaint[],
  balanced: boolean,
  unlockedStyles: PaintStyle[]
): PaintSetters {
  /** The recipe can be longer than this theme's colors. The rest is kept for a theme with more. */
  const save = (next: ColorPaint[], more: Partial<Look> = {}) =>
    store.update((look) => ({ ...more, recipe: [...next, ...look.recipe.slice(next.length)] }));
  const one = (index: number, change: Partial<ColorPaint>) =>
    save(paints.map((paint, item) => (item === index ? { ...paint, ...change } : paint)));
  const all = (change: Partial<ColorPaint>) => save(paints.map((paint) => ({ ...paint, ...change })));
  return {
    setPaintStyle(index, style) {
      if (unlockedStyles.includes(style)) one(index, { style });
    },
    setPaintWeight: (index, weight) => save(withWeight(paints, index, weight)),
    setPaintLength: (index, length) => one(index, { length, fine: true }),
    setPaintOpacity: (index, opacity) => one(index, { opacity, fine: true }),
    setPaintAim(index, aim) {
      if (balanced && basePaints.length > 0) store.update({ rotation: turn(aim - (index * 360) / basePaints.length) });
      else one(index, { aim, fine: true });
    },
    setPaintReach: (index, reach) => one(index, { reach, fine: true }),
    setAllStyle(style) {
      if (unlockedStyles.includes(style)) all({ style });
    },
    setAllWeight: (weight) => save(sameWeight(paints, weight)),
    setAllLength: (length) => save(sameLength(paints, length)),
    setAllReach: (reach) => all({ reach, fine: true }),
    setAllOpacity: (opacity) => save(sameOpacity(paints, opacity)),
    movePaint(from, to) {
      if (from === to || !basePaints[from] || !basePaints[to]) return;
      const next = basePaints.slice();
      next.splice(to, 0, ...next.splice(from, 1));
      save(next);
    },
    setBalanced(on) {
      if (on) store.update({ balanced: true, rotation: turn(basePaints[0]?.aim ?? 0) });
      else save(paints, { balanced: false });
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

/** Dims the page around a paint slider while it is dragged. */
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
  const unlockedStyles = useMemo(
    () => (owner ? PAINT_STYLES.map((item) => item.id) : starterStyles()),
    [owner]
  );
  const activeColors = useMemo(
    () => (look.deckOverride && deckColors?.length ? deckColors : themeById(theme).colors),
    [look.deckOverride, deckColors, theme]
  );
  const { recipe, balanced, rotation } = look;
  const basePaints = useMemo(() => {
    const base = reconcile(themeById(theme).colors, recipe, unlockedStyles);
    return base.map((paint, index) => ({ ...paint, color: activeColors[index % activeColors.length] }));
  }, [theme, recipe, unlockedStyles, activeColors]);
  const paints = useMemo(() => {
    if (!balanced) return basePaints;
    const step = 360 / basePaints.length;
    return basePaints.map((paint, index) => ({ ...paint, aim: turn(rotation + index * step) }));
  }, [basePaints, balanced, rotation]);

  const simpleSlots = useMemo(() => slotsFor(look, activeColors.length), [look, activeColors]);
  const buttons = useMemo(() => buttonsFor(look, simpleSlots), [look, simpleSlots]);
  useLayoutEffect(() => {
    applyLook({ ...look, simpleSlots, buttons }, theme, activeColors, paints);
  }, [look, simpleSlots, buttons, theme, activeColors, paints]);
  usePeek(look.peek);

  const setters = useMemo(() => makeSetters(store, unlocked, activeColors.length), [store, unlocked, activeColors.length]);
  const paintSetters = useMemo(
    () => makePaintSetters(store, paints, basePaints, balanced, unlockedStyles),
    [store, paints, basePaints, balanced, unlockedStyles]
  );
  const { simple, themeScope, mode, stage } = look;
  const artwork = useMemo(() => {
    if (simple || themeScope === "buttons" || themeScope === "neither") return [];
    const strength = 0.78 + (STAGES[stage]?.mid ?? 1) * 0.22;
    return composeArtwork(paints, mode === "sky" ? strength * 0.7 : strength);
  }, [simple, themeScope, mode, stage, paints]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...look,
      theme,
      simpleSlots,
      buttons,
      ...setters,
      ...paintSetters,
      paints,
      artwork,
      unlocked,
      claimFrom,
      unlockedStyles,
      skyNav: look.mode === "sky",
      activeColors,
      setDeckColors,
      saveError,
    }),
    [look, theme, simpleSlots, buttons, setters, paintSetters, paints, artwork, unlocked, claimFrom, unlockedStyles, activeColors, saveError]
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
