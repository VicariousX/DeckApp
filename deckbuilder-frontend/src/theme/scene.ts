import { contrast, mix, standOut } from "./contrast";
import type { Stage } from "./stages";

export type SceneStyle = "glow" | "aurora" | "hills" | "glass" | "orbs" | "contours";

/** The picture behind the page in Studio. It is drawn from all of the theme's colors at once. */
export type Scene = {
  style: SceneStyle;
  /** 0 to 100. Even at 100, text on top of it stays readable. */
  strength: number;
  /** 0 to 100. What it changes depends on the style, see `size` in SCENES. */
  size: number;
  /** Which arrangement of shapes and colors is drawn. */
  seed: number;
};

export const SCENES: { id: SceneStyle; label: string; size: string }[] = [
  { id: "glow", label: "Soft glow", size: "Spread" },
  { id: "aurora", label: "Aurora", size: "Reach" },
  { id: "hills", label: "Hills", size: "Height" },
  { id: "glass", label: "Stained glass", size: "Reach" },
  { id: "orbs", label: "Orbs", size: "Size" },
  { id: "contours", label: "Contours", size: "Spacing" },
];

export const DEFAULT_SCENE: Scene = { style: "glow", strength: 40, size: 60, seed: 0 };

const SEEDS = 1000;

const percent = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value))) : fallback;

export function readScene(value: unknown): Scene | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<Scene>;
  const style = SCENES.find((item) => item.id === raw.style)?.id;
  if (!style) return undefined;
  return {
    style,
    strength: percent(raw.strength, DEFAULT_SCENE.strength),
    size: percent(raw.size, DEFAULT_SCENE.size),
    seed: typeof raw.seed === "number" && Number.isInteger(raw.seed) && raw.seed >= 0 ? raw.seed % SEEDS : 0,
  };
}

export function shuffled(scene: Scene): Scene {
  return { ...scene, seed: (scene.seed + 1) % SEEDS };
}

/** Until December 2026 every color had one of twelve styles of its own. Each maps to the closest scene. */
const OLD_STYLES: Record<string, SceneStyle> = {
  splotch: "glow",
  watercolor: "glow",
  bands: "aurora",
  stripes: "aurora",
  sky: "aurora",
  horizon: "hills",
  tide: "hills",
  lattice: "glass",
  shards: "glass",
  bubbles: "orbs",
  rings: "orbs",
  bloom: "orbs",
};

/** The scene for a saved list of painted colors. The first color was the front one, so its style decides. */
export function sceneFromRecipe(recipe: unknown): Scene | undefined {
  if (!Array.isArray(recipe)) return undefined;
  const paints = recipe.filter((item) => item && typeof item === "object" && OLD_STYLES[item.style]);
  if (!paints.length) return undefined;
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  // The oldest ones counted opacity from 0 to 4 and weight from 1 to 5.
  return {
    style: OLD_STYLES[paints[0].style],
    strength: percent(average(paints.map((paint) => (paint.fine ? paint.opacity : paint.opacity * 25))), DEFAULT_SCENE.strength),
    size: percent(average(paints.map((paint) => (paint.fine ? paint.weight : paint.weight * 20))), DEFAULT_SCENE.size),
    seed: 0,
  };
}

/** How much of a color the page can take, from 0 to 1, before text on it gets hard to read. */
export function mostInk(color: string, stage: Pick<Stage, "bg" | "text" | "muted">): number {
  const readable = (amount: number) => {
    const under = mix(stage.bg, color, amount);
    return contrast(stage.text, under) >= 6 && contrast(stage.muted, under) >= 3.6;
  };
  let amount = 0.12;
  while (amount < 0.7 && readable(amount + 0.02)) amount += 0.02;
  return amount;
}

/** The slider as a share of `mostInk`. It never reaches nothing, as the "Buttons" setting already is that. */
export function strengthOf(scene: Scene): number {
  return 0.2 + (scene.strength / 100) * 0.8;
}

/** The colors a scene is drawn in. Black glass at night or white glass on paper would look like a hole in the window. */
export function sceneInks(style: SceneStyle, colors: string[], stage: Pick<Stage, "bg" | "text">): string[] {
  return style === "glass" ? colors.map((color) => standOut(color, stage.text, [stage.bg], 2.2)) : colors;
}

/** Quiet text for a page with this scene: moved toward the main text until it reads on the strongest color. */
export function mutedOver(scene: Scene, colors: string[], stage: Pick<Stage, "bg" | "text" | "muted">): string {
  const under = sceneInks(scene.style, colors, stage).map((color) => mix(stage.bg, color, mostInk(color, stage) * strengthOf(scene)));
  // A little over 4.5, for the places where two shapes overlap.
  return standOut(stage.muted, stage.text, under, 5);
}
