import { describe, expect, it } from "vitest";
import { litStage } from "./cast";
import { adjustStage, contrast, mix } from "./contrast";
import { readLook } from "./look";
import { readPresets } from "./presets";
import { DEFAULT_SCENE, mostInk, mutedOver, readScene, SCENES, sceneFromRecipe, shuffled, strengthOf, sceneShades } from "./scene";
import { STAGES } from "./stages";
import { THEMES } from "./themes";

const OLD = ["splotch", "watercolor", "bands", "stripes", "bubbles", "rings", "horizon", "sky", "bloom", "lattice", "tide", "shards"];
const paint = (style: string, more = {}) => ({ color: "#123456", style, weight: 40, opacity: 70, fine: true, ...more });

describe("a scene saved before the styles were replaced", () => {
  it("opens every old style as one of the new ones", () => {
    const ids = SCENES.map((item) => item.id);
    for (const style of OLD) expect(ids).toContain(sceneFromRecipe([paint(style)])?.style);
  });

  it("follows the front color, and keeps how strong and large the paint was", () => {
    const recipe = [paint("horizon"), paint("bubbles", { opacity: 30, weight: 60 })];
    expect(readLook({ recipe }).scene).toEqual({ style: "hills", strength: 50, size: 50, seed: 0 });
    // The oldest ones counted opacity to 4 and weight to 5.
    expect(sceneFromRecipe([{ color: "#fff", style: "rings", weight: 5, opacity: 2 }])).toMatchObject({ strength: 50, size: 100 });
  });

  it("gives way to a scene picked since, and leaves an unpainted look alone", () => {
    const scene = { style: "glass" as const, strength: 10, size: 20, seed: 3 };
    expect(readLook({ recipe: [paint("sky")], scene }).scene).toEqual(scene);
    expect(readLook({ recipe: [] }).scene).toBeUndefined();
  });

  it("keeps old presets, with their recipe for older versions of the app", () => {
    const recipe = [paint("shards")];
    const [preset] = readPresets([{ id: "a", name: "A", recipe }]);
    expect(preset).toMatchObject({ name: "A", recipe, scene: { style: "glass" } });
    expect(readPresets([{ id: "b", name: "B", recipe: [] }])[0].scene).toEqual(DEFAULT_SCENE);
  });
});

describe("a scene", () => {
  it("reads broken values as usable ones", () => {
    expect(readScene({ style: "glow", strength: 900, size: "x", seed: -1 })).toEqual({ ...DEFAULT_SCENE, strength: 100 });
    expect(readScene({ style: "plaid" })).toBeUndefined();
  });

  it("changes only the arrangement on a shuffle", () => {
    expect(shuffled(DEFAULT_SCENE)).toEqual({ ...DEFAULT_SCENE, seed: 1 });
  });

  it("keeps text readable at full strength, for every theme and light level", () => {
    const scene = { ...DEFAULT_SCENE, strength: 100 };
    for (const theme of THEMES) {
      STAGES.forEach((_, index) => {
        const lit = litStage(index, "tan", theme.colors);
        const stage = { ...lit, ...adjustStage(lit) };
        const muted = mutedOver(scene, theme.colors, stage);
        for (const color of theme.colors) {
          const under = mix(stage.bg, color, mostInk(color, stage) * strengthOf(scene));
          expect(contrast(stage.text, under), `${theme.id} ${lit.id}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(muted, under), `${theme.id} ${lit.id} muted`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  });

  it("has no glass that melts into the page, and stays readable on all of it", () => {
    const scene = { ...DEFAULT_SCENE, style: "glass" as const, strength: 100 };
    for (const theme of THEMES) {
      STAGES.forEach((_, index) => {
        const lit = litStage(index, "tan", theme.colors);
        const stage = { ...lit, ...adjustStage(lit) };
        const muted = mutedOver(scene, theme.colors, stage);
        for (const { color, most } of sceneShades("glass", theme.colors, stage)) {
          const under = mix(stage.bg, color, most * strengthOf(scene));
          expect(contrast(stage.text, under), `${theme.id} ${lit.id} text`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(under, stage.bg), `${theme.id} ${lit.id} glass`).toBeGreaterThan(1.08);
          expect(contrast(muted, under), `${theme.id} ${lit.id} muted`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  });

  it("tells white glass from black glass at every light level", () => {
    const [white, black] = ["#f4efe2", "#161616"];
    STAGES.forEach((_, index) => {
      const lit = litStage(index, "tan", [white, black]);
      const stage = { ...lit, ...adjustStage(lit) };
      const [pale, dark] = sceneShades("glass", [white, black], stage).map(({ color, most }) => mix(stage.bg, color, most));
      expect(contrast(pale, dark), lit.id).toBeGreaterThan(1.3);
    });
  });
});
