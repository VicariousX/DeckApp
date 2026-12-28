import { readButtonWeights, type ButtonWeights } from "./buttons";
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

export const PRESET_LIMIT = 24;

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
    .slice(0, PRESET_LIMIT)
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

/** The account's presets, with the ones created or removed here (`touched`) as they are here. */
export function mergePresets(remote: PaintPreset[], here: PaintPreset[], touched: ReadonlySet<string>): PaintPreset[] {
  return [
    ...here.filter((preset) => touched.has(preset.id)),
    ...remote.filter((preset) => !touched.has(preset.id)),
  ].slice(0, PRESET_LIMIT);
}
