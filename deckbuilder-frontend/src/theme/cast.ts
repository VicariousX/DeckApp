import { contrast, mix } from "./contrast";
import { withLampTint, STAGES, type LampTintId, type Stage } from "./stages";
import { THEMES } from "./themes";
import type { SimpleSlots, SlotChoice } from "./simple";

/**
 * Which of a theme's colors plays which part, so no two themes are laid out the same.
 * Each part lists color numbers in order of preference, counted as in the catalog.
 * A main button or accent takes the first one that can be seen on the page, so a
 * white and black theme has white buttons at night and black ones on paper.
 */
type Parts = { bar: string; button: string; accent: string; ground: number };

const parts = (bar: string, button: string, accent: string, ground: number): Parts => ({ bar, button, accent, ground });

const CASTS: Record<string, Parts> = {
  dusk: parts("1", "2", "2", 1),
  ember: parts("1", "2", "2", 1),
  gilt: parts("21", "12", "12", 1),
  tide: parts("1", "2", "2", 2),
  briar: parts("1", "2", "2", 1),
  veil: parts("1", "2", "2", 2),
  hollow: parts("1", "2", "2", 2),
  relic: parts("2", "3", "13", 3),
  rift: parts("3", "2", "1", 3),
  ashen: parts("3", "2", "32", 2),

  azorius: parts("1", "2", "2", 2),
  dimir: parts("2", "1", "1", 1),
  rakdos: parts("1", "2", "2", 2),
  gruul: parts("1", "2", "1", 1),
  selesnya: parts("2", "1", "1", 1),
  orzhov: parts("21", "12", "12", 1),
  izzet: parts("1", "2", "2", 1),
  golgari: parts("1", "2", "2", 2),
  boros: parts("2", "1", "1", 1),
  simic: parts("1", "2", "2", 1),

  bant: parts("2", "3", "13", 2),
  esper: parts("2", "13", "2", 3),
  grixis: parts("3", "1", "3", 2),
  jund: parts("3", "2", "3", 1),
  naya: parts("3", "2", "1", 1),
  abzan: parts("3", "12", "3", 1),
  jeskai: parts("3", "2", "1", 1),
  sultai: parts("1", "3", "2", 2),
  mardu: parts("1", "23", "1", 3),
  temur: parts("3", "1", "2", 2),

  yore: parts("3", "4", "2", 2),
  glint: parts("1", "3", "4", 4),
  dune: parts("1", "3", "4", 4),
  ink: parts("2", "4", "3", 3),
  witch: parts("3", "4", "2", 2),
  wubrg: parts("1", "2", "4", 5),
};

const keyOf = (colors: string[]) => [...colors].sort().join(" ");
const THEME_BY_COLORS = new Map(THEMES.map((theme) => [keyOf(theme.colors), theme]));

export type Cast = { bar: number; button: number; accent: number; ground: number };

/** The parts for these colors on this page. An open deck's colors get the parts of the matching theme. */
export function castFor(colors: string[], page: string): Cast {
  const theme = THEME_BY_COLORS.get(keyOf(colors));
  const cast = (theme && CASTS[theme.id]) ?? (colors.length > 1 ? parts("1", "2", "2", 1) : parts("1", "1", "1", 1));
  // The deck's colors can come in another order than the catalog's.
  const at = (number: number) => Math.max(0, colors.indexOf(theme ? theme.colors[number - 1] : colors[number - 1]));
  const options = (list: string) => [...list].map((digit) => at(Number(digit)));
  const seen = (list: string) => options(list).find((index) => contrast(colors[index], page) >= 1.7) ?? options(list)[0];
  const button = seen(cast.button);
  const bars = options(cast.bar);
  return { bar: bars.find((index) => index !== button) ?? bars[0], button, accent: seen(cast.accent), ground: at(cast.ground) };
}

export function castSlots(colors: string[], page: string): SimpleSlots {
  if (colors.length <= 1) return ["standard", "standard", 0, 0, 0];
  const { bar, button, accent } = castFor(colors, page);
  return ["standard", accent, bar, button, accent];
}

const PARCHMENT = "#d8c48c";
const isPale = (color: string) => contrast(color, "#000000") > 13;
const isInk = (color: string) => contrast(color, "#000000") < 1.5;

/** White light turns gray on a dark page, so it is warmed first. */
export const glow = (color: string, stage: Stage) => (isPale(color) && stage.tone === "dark" ? PARCHMENT : color);

/** The light level, tinted toward the theme's ground color. */
export function litStage(index: number, lamp: LampTintId, colors?: string[]): Stage {
  const stage = withLampTint(STAGES[index] ?? STAGES[0], lamp);
  if (!colors?.length) return stage;
  const ground = colors[castFor(colors, stage.bg).ground];
  const dark = stage.tone === "dark";
  const amount = isPale(ground) || isInk(ground) ? 0.05 : dark ? 0.13 : 0.09;
  const tint = (color: string) => mix(color, glow(ground, stage), amount);
  return { ...stage, bg: tint(stage.bg), surface: tint(stage.surface), surfaceAlt: tint(stage.surfaceAlt), highlight: tint(stage.highlight) };
}

const CORNERS = ["0% 0%", "100% 100%", "100% 0%", "0% 100%", "50% 100%"];

/** Every theme color as soft light from the edges of the page. The middle stays calm for the cards. */
export function washOf(colors: string[], stage: Stage): string {
  return colors
    .slice(0, 5)
    .map((color, index) => {
      const strength = isPale(color) ? 26 : 44;
      return `radial-gradient(ellipse 62% 46% at ${CORNERS[index]}, color-mix(in srgb, ${glow(color, stage)} ${strength}%, transparent), transparent)`;
    })
    .join(", ");
}

/** The theme's other colors side by side, for the line under the bar. Nothing for a one color theme. */
export function ribbonOf(all: string[], bar: SlotChoice): string {
  if (all.length < 2) return "none";
  const colors = all.filter((_, index) => index !== bar);
  const stops = colors.map((color, index) => `${color} ${(index / colors.length) * 100}% ${((index + 1) / colors.length) * 100}%`);
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
