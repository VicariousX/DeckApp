import { supabase } from "../lib/supabaseClient";
import { readButtonWeights, type ButtonWeights } from "./buttons";
import { readButtonLabels, type ButtonLabelMap } from "./buttonLabels";
import { readSimpleDesign, readSimpleMotion, readSimpleSlots, readThemeScope, type SimpleDesign, type SimpleMotion, type SimpleSlots, type ThemeScope } from "./simple";
import type { ColorPaint } from "./paint";
import { readLampTint, type LampTintId } from "./stages";

export type PresetKind = "button" | "background" | "combined";

export type PaintPreset = {
  id: string;
  name: string;
  kind: PresetKind;
  theme: string;
  mode: "standard" | "sky";
  stage: number;
  lampTint?: LampTintId;
  recipe: ColorPaint[];
  balanced: boolean;
  rotation: number;
  peek: boolean;
  buttons: ButtonWeights;
};

export type PaintStudio = {
  recipe: ColorPaint[];
  balanced: boolean;
  rotation: number;
  peek: boolean;
  buttons: ButtonWeights | null;
  presets: PaintPreset[] | null;
  lampTint: LampTintId | null;
  buttonLabels: ButtonLabelMap;
  labelMode: boolean;
  simple: boolean;
  simpleDesign: SimpleDesign;
  simpleMotion: SimpleMotion;
  simpleSlots: SimpleSlots;
  themeScope: ThemeScope;
  deckOverride: boolean;
};

function readKind(value: unknown): PresetKind {
  if (value === "button" || value === "background" || value === "combined") return value;
  return "combined";
}

export function readPresets(value: unknown): PaintPreset[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is PaintPreset => {
      if (!item || typeof item !== "object") return false;
      const preset = item as PaintPreset;
      return typeof preset.id === "string" && typeof preset.name === "string" && Array.isArray(preset.recipe);
    })
    .slice(0, 24)
    .map((preset) => ({
      ...preset,
      kind: readKind(preset.kind),
      buttons: readButtonWeights(preset.buttons),
      balanced: preset.balanced === true,
      rotation: typeof preset.rotation === "number" ? preset.rotation : 0,
      peek: preset.peek !== false,
      mode: preset.mode === "sky" ? "sky" : "standard",
      stage: Number.isFinite(preset.stage) ? preset.stage : 0,
      lampTint: preset.lampTint ? readLampTint(preset.lampTint) : undefined,
    }));
}

export async function loadPaintStudio(userId: string | null): Promise<PaintStudio | null> {
  if (!userId) return null;
  const { data, error } = await supabase
    .from("user_prefs")
    .select("paint_studio")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const raw = (data as { paint_studio?: Partial<PaintStudio> }).paint_studio;
  if (!raw || typeof raw !== "object") return null;
  return {
    recipe: Array.isArray(raw.recipe) ? raw.recipe : [],
    balanced: raw.balanced === true,
    rotation: typeof raw.rotation === "number" ? raw.rotation : 0,
    peek: raw.peek !== false,
    buttons: raw.buttons ? readButtonWeights(raw.buttons) : null,
    presets: Array.isArray(raw.presets) ? readPresets(raw.presets) : null,
    lampTint: raw.lampTint ? readLampTint(raw.lampTint) : null,
    buttonLabels: readButtonLabels(raw.buttonLabels),
    labelMode: raw.labelMode === true,
    simple: raw.simple === true,
    simpleDesign: readSimpleDesign(raw.simpleDesign),
    simpleMotion: readSimpleMotion(raw.simpleMotion),
    simpleSlots: readSimpleSlots(raw.simpleSlots, 5, raw.simpleMotion),
    themeScope: readThemeScope(raw.themeScope),
    deckOverride: raw.deckOverride === true,
  };
}

export async function savePaintStudio(userId: string | null, studio: PaintStudio): Promise<void> {
  if (!userId) return;
  await supabase.from("user_prefs").upsert(
    {
      user_id: userId,
      paint_studio: studio,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
}
