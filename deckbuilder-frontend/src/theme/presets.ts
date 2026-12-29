import { readBackdrop, type Backdrop } from "./background";
import { fromOldButtons, readButtonTypes, readCorners, readSiteStyle, styleById, type ButtonTypes, type Corners, type SiteStyle } from "./buttons";
import { DEFAULT_SCENE, readScene, sceneFromRecipe, type Scene } from "./scene";
import { readSimpleSlots, readThemeScope, type SimpleSlots, type ThemeScope } from "./simple";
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
  scene: Scene;
  /** What `scene` was before December 2026. Kept, as versions of the app from then drop a preset without it. */
  recipe: unknown[];
  /** Buttons made in the editor there was before the five types. */
  buttons?: unknown;
  /** The rest of the look. Missing on presets from before December 2026. */
  more?: { backdrop: Backdrop; style: SiteStyle; corners: Corners; buttonTypes: ButtonTypes; slots: SimpleSlots; scope: ThemeScope };
  /** Set on a look saved in the Simple mode there was before that. */
  simple?: { design: unknown; slots: SimpleSlots; scope: ThemeScope };
};

export const PRESET_LIMIT = 24;

function readSimple(value: unknown): PaintPreset["simple"] {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { design?: unknown; slots?: unknown; scope?: unknown };
  return { design: raw.design, slots: readSimpleSlots(raw.slots, 5), scope: readThemeScope(raw.scope) };
}

function readMore(value: unknown, buttons: unknown): PaintPreset["more"] {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const style = readSiteStyle(raw.style) ?? readSiteStyle(raw.buttonStyle) ?? "soft";
  const edited = raw.ownButtons === true || raw.buttonStyle === "custom";
  const start = edited ? fromOldButtons(buttons) : styleById(style);
  return {
    backdrop: readBackdrop(raw.backdrop) ?? "scene",
    style,
    corners: readCorners(raw.corners) ?? start.corners,
    buttonTypes: readButtonTypes(raw.buttonTypes) ?? start.buttons,
    slots: readSimpleSlots(raw.slots, 5),
    scope: readThemeScope(raw.scope),
  };
}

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
      return typeof preset.id === "string" && typeof preset.name === "string" && (Array.isArray(preset.recipe) || !!readScene(preset.scene));
    })
    .slice(0, PRESET_LIMIT)
    .map((preset) => ({
      ...preset,
      kind: readKind(preset.kind),
      scene: readScene(preset.scene) ?? sceneFromRecipe(preset.recipe) ?? DEFAULT_SCENE,
      recipe: preset.recipe ?? [],
      mode: preset.mode === "sky" ? "sky" : "standard",
      stage: Number.isFinite(preset.stage) ? preset.stage : 0,
      lampTint: preset.lampTint ? readLampTint(preset.lampTint) : undefined,
      more: readMore(preset.more, preset.buttons),
      simple: readSimple(preset.simple),
    }));
}

/** The account's presets, with the ones created or removed here (`touched`) as they are here. */
export function mergePresets(remote: PaintPreset[], here: PaintPreset[], touched: ReadonlySet<string>): PaintPreset[] {
  return [
    ...here.filter((preset) => touched.has(preset.id)),
    ...remote.filter((preset) => !touched.has(preset.id)),
  ].slice(0, PRESET_LIMIT);
}
