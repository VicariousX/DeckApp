/** Accent catalogs. Surfaces come from the mode, not the theme. */

import { normalizeColorIdentity, type ColorLetter } from "../lib/cards/cardSort";

export type ThemeGroup = "house" | "color" | "guild" | "shard" | "wedge" | "four" | "five";

export type ThemeMeta = {
  id: string;
  label: string;
  group: ThemeGroup;
  blurb: string;
  colors: string[];
  swatch: string;
  /** A deck in exactly these colors unlocks the theme. Null for House themes. */
  identity: ColorLetter[] | null;
  /** How many color themes have to be unlocked first. Null for the rest, and for Arcane. */
  milestone: number | null;
};

export type AppThemeId = string;

const MANA = {
  W: "#f4efe2",
  U: "#0e68ab",
  B: "#161616",
  R: "#c4322f",
  G: "#1f7a45",
} as const;

const ARCANE = "#6d5efc";
const AQUA = "#1a8f8a";
const COPPER = "#b5814a";
const BONE = "#e4d2ae";

export const STARTER_THEME = "arcane";

/** Hard stops, for the catalog swatch only. Chrome uses a softer mix. */
export function accentStripe(colors: string[]): string {
  if (colors.length <= 1) return colors[0] ?? ARCANE;
  const stops = colors.map((color, index) => {
    const start = (index / colors.length) * 100;
    const end = ((index + 1) / colors.length) * 100;
    return `${color} ${start}% ${end}%`;
  });
  return `linear-gradient(135deg, ${stops.join(", ")})`;
}

function theme(
  id: string,
  label: string,
  group: ThemeGroup,
  blurb: string,
  colors: string[],
): ThemeMeta {
  const mana = (Object.keys(MANA) as ColorLetter[]).filter((letter) => colors.includes(MANA[letter]));
  const identity = group === "house" ? null : mana;
  return { id, label, group, blurb, colors, swatch: accentStripe(colors), identity, milestone: null };
}

const HOUSE: ThemeMeta[] = [
  theme("arcane", "Arcane", "house", "Violet", [ARCANE]),
  theme("aqua", "Aqua", "house", "Deep teal", [AQUA]),
  theme("dusk", "Dusk", "house", "Blue set into violet", [MANA.U, ARCANE]),
  theme("ember", "Ember", "house", "Red and copper", [MANA.R, COPPER]),
  theme("gilt", "Gilt", "house", "Bone and ink", [BONE, "#2c2822"]),
  theme("tide", "Tide", "house", "Blue and aqua", [MANA.U, AQUA]),
  theme("briar", "Briar", "house", "Green and antique gold", [MANA.G, COPPER]),
  theme("veil", "Veil", "house", "White and violet", [MANA.W, ARCANE]),
  theme("hollow", "Hollow", "house", "Black and aqua", [MANA.B, AQUA]),
  theme("relic", "Relic", "house", "White, black, and gold", [MANA.W, MANA.B, COPPER]),
  theme("rift", "Rift", "house", "Blue, red, and violet", [MANA.U, MANA.R, ARCANE]),
  theme("ashen", "Ashen", "house", "Black, red, and bone", [MANA.B, MANA.R, BONE]),
];

const MANA_THEMES: ThemeMeta[] = [
  theme("colorless", "Colorless", "color", "No color", ["#b7bcc4"]),
  theme("white", "White", "color", "White", [MANA.W]),
  theme("blue", "Blue", "color", "Blue", [MANA.U]),
  theme("black", "Black", "color", "Black", [MANA.B]),
  theme("red", "Red", "color", "Red", [MANA.R]),
  theme("green", "Green", "color", "Green", [MANA.G]),

  theme("azorius", "Azorius", "guild", "White and blue", [MANA.W, MANA.U]),
  theme("dimir", "Dimir", "guild", "Blue and black", [MANA.U, MANA.B]),
  theme("rakdos", "Rakdos", "guild", "Black and red", [MANA.B, MANA.R]),
  theme("gruul", "Gruul", "guild", "Red and green", [MANA.R, MANA.G]),
  theme("selesnya", "Selesnya", "guild", "Green and white", [MANA.G, MANA.W]),
  theme("orzhov", "Orzhov", "guild", "White and black", [MANA.W, MANA.B]),
  theme("izzet", "Izzet", "guild", "Blue and red", [MANA.U, MANA.R]),
  theme("golgari", "Golgari", "guild", "Black and green", [MANA.B, MANA.G]),
  theme("boros", "Boros", "guild", "Red and white", [MANA.R, MANA.W]),
  theme("simic", "Simic", "guild", "Green and blue", [MANA.G, MANA.U]),

  theme("bant", "Bant", "shard", "White, blue, and green", [MANA.W, MANA.U, MANA.G]),
  theme("esper", "Esper", "shard", "White, blue, and black", [MANA.W, MANA.U, MANA.B]),
  theme("grixis", "Grixis", "shard", "Blue, black, and red", [MANA.U, MANA.B, MANA.R]),
  theme("jund", "Jund", "shard", "Black, red, and green", [MANA.B, MANA.R, MANA.G]),
  theme("naya", "Naya", "shard", "Red, green, and white", [MANA.R, MANA.G, MANA.W]),

  theme("abzan", "Abzan", "wedge", "White, black, and green", [MANA.W, MANA.B, MANA.G]),
  theme("jeskai", "Jeskai", "wedge", "Blue, red, and white", [MANA.U, MANA.R, MANA.W]),
  theme("sultai", "Sultai", "wedge", "Black, green, and blue", [MANA.B, MANA.G, MANA.U]),
  theme("mardu", "Mardu", "wedge", "Red, white, and black", [MANA.R, MANA.W, MANA.B]),
  theme("temur", "Temur", "wedge", "Green, blue, and red", [MANA.G, MANA.U, MANA.R]),

  theme("yore", "Yore", "four", "Without green", [MANA.W, MANA.U, MANA.B, MANA.R]),
  theme("glint", "Glint", "four", "Without white", [MANA.U, MANA.B, MANA.R, MANA.G]),
  theme("dune", "Dune", "four", "Without blue", [MANA.W, MANA.B, MANA.R, MANA.G]),
  theme("ink", "Ink", "four", "Without black", [MANA.W, MANA.U, MANA.R, MANA.G]),
  theme("witch", "Witch", "four", "Without red", [MANA.W, MANA.U, MANA.B, MANA.G]),

  theme("wubrg", "WUBRG", "five", "All five colors", [MANA.W, MANA.U, MANA.B, MANA.R, MANA.G]),
];

/** Color combinations to complete for each House theme, in the order they are listed. */
const MILESTONE_STEP = 3;

export const THEMES: ThemeMeta[] = [
  // Arcane is first and free. The last step is shorter, because the combinations run out.
  ...HOUSE.map((item, index) => ({
    ...item,
    milestone: index === 0 ? null : Math.min(index * MILESTONE_STEP, MANA_THEMES.length),
  })),
  ...MANA_THEMES,
];
export const THEME_IDS: AppThemeId[] = THEMES.map((item) => item.id);
const THEME_SET = new Set(THEME_IDS);

export function isAppTheme(value: string | null | undefined): value is AppThemeId {
  return !!value && THEME_SET.has(value);
}

export function themeById(id: string | null | undefined): ThemeMeta {
  return THEMES.find((item) => item.id === id) ?? THEMES.find((item) => item.id === STARTER_THEME)!;
}

/** How many color combinations have been completed. */
export function combinationsDone(unlocked: AppThemeId[]): number {
  return MANA_THEMES.filter((item) => unlocked.includes(item.id)).length;
}

/** House themes that this many color combinations have earned. */
export function themesForMilestones(done: number): ThemeMeta[] {
  return THEMES.filter((item) => item.milestone !== null && item.milestone <= done);
}

/** The theme a deck with this color identity unlocks. */
export function themesForIdentity(letters: string[]): ThemeMeta[] {
  const wanted = normalizeColorIdentity(letters).join("");
  return THEMES.filter((item) => item.identity?.join("") === wanted);
}

export function paletteFromIdentity(letters: string[] | null | undefined, known = true): string[] | null {
  const order = ["W", "U", "B", "R", "G"] as const;
  const have = new Set((letters ?? []).map((letter) => letter.toUpperCase()));
  const picked = order.filter((letter) => have.has(letter)).map((letter) => MANA[letter]);
  if (picked.length) return picked;
  return known ? ["#b7bcc4"] : null;
}

export const THEME_GROUPS: { id: ThemeGroup; label: string }[] = [
  { id: "house", label: "House" },
  { id: "color", label: "Colors" },
  { id: "guild", label: "Guilds" },
  { id: "shard", label: "Shards" },
  { id: "wedge", label: "Wedges" },
  { id: "four", label: "Four colors" },
  { id: "five", label: "Five colors" },
];

export function themesInGroup(group: ThemeGroup): ThemeMeta[] {
  return THEMES.filter((item) => item.group === group);
}
