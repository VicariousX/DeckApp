/** Accent catalogs. Surfaces come from the mode, not the theme. */

export type ThemeGroup = "deckapp" | "mono" | "guild" | "triple" | "quad" | "wubrg";

export type ThemeMeta = {
  id: string;
  label: string;
  group: ThemeGroup;
  blurb: string;
  colors: string[];
  swatch: string;
};

export type AppThemeId = string;

const MANA = {
  W: "#f4efe2",
  U: "#0e68ab",
  B: "#141414",
  R: "#d3202a",
  G: "#0b7a3a",
} as const;

const INK = [
  { id: "arcane", label: "Arcane", hex: "#7c5cff" },
  { id: "aqua", label: "Aqua", hex: "#14c4b4" },
  { id: "blush", label: "Blush", hex: "#f254a8" },
  { id: "honey", label: "Honey", hex: "#f0b429" },
  { id: "citrus", label: "Citrus", hex: "#b6d63a" },
] as const;

export const STARTER_THEME = "arcane";

export function accentGradient(colors: string[]): string {
  if (colors.length <= 1) {
    const color = colors[0] ?? "#7c5cff";
    return `linear-gradient(145deg, ${color}, color-mix(in srgb, ${color} 70%, black))`;
  }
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
  return { id, label, group, blurb, colors, swatch: accentGradient(colors) };
}

function deckAppThemes(): ThemeMeta[] {
  const rows: ThemeMeta[] = [];
  const count = INK.length;
  for (let mask = 1; mask < 1 << count; mask += 1) {
    const picked = INK.filter((_, index) => mask & (1 << index));
    const id = picked.length === count ? "spectrum" : picked.map((ink) => ink.id).join("-");
    const label = picked.length === count ? "Spectrum" : picked.map((ink) => ink.label).join(" ");
    rows.push(theme(id, label, "deckapp", `${picked.length} DeckApp ${picked.length === 1 ? "color" : "colors"}`, picked.map((ink) => ink.hex)));
  }
  return rows.sort((a, b) => a.colors.length - b.colors.length || a.label.localeCompare(b.label));
}

const MANA_THEMES: ThemeMeta[] = [
  theme("colorless", "Colorless", "mono", "No color", ["#c5c8ce"]),
  theme("white", "White", "mono", "White", [MANA.W]),
  theme("blue", "Blue", "mono", "Blue", [MANA.U]),
  theme("black", "Black", "mono", "Black", [MANA.B]),
  theme("red", "Red", "mono", "Red", [MANA.R]),
  theme("green", "Green", "mono", "Green", [MANA.G]),

  theme("azorius", "Azorius", "guild", "White / Blue", [MANA.W, MANA.U]),
  theme("dimir", "Dimir", "guild", "Blue / Black", [MANA.U, MANA.B]),
  theme("rakdos", "Rakdos", "guild", "Black / Red", [MANA.B, MANA.R]),
  theme("gruul", "Gruul", "guild", "Red / Green", [MANA.R, MANA.G]),
  theme("selesnya", "Selesnya", "guild", "White / Green", [MANA.W, MANA.G]),
  theme("orzhov", "Orzhov", "guild", "White / Black", [MANA.W, MANA.B]),
  theme("izzet", "Izzet", "guild", "Blue / Red", [MANA.U, MANA.R]),
  theme("golgari", "Golgari", "guild", "Black / Green", [MANA.B, MANA.G]),
  theme("boros", "Boros", "guild", "Red / White", [MANA.R, MANA.W]),
  theme("simic", "Simic", "guild", "Green / Blue", [MANA.G, MANA.U]),

  theme("bant", "Bant", "triple", "White / Blue / Green", [MANA.W, MANA.U, MANA.G]),
  theme("esper", "Esper", "triple", "White / Blue / Black", [MANA.W, MANA.U, MANA.B]),
  theme("grixis", "Grixis", "triple", "Blue / Black / Red", [MANA.U, MANA.B, MANA.R]),
  theme("jund", "Jund", "triple", "Black / Red / Green", [MANA.B, MANA.R, MANA.G]),
  theme("naya", "Naya", "triple", "Red / Green / White", [MANA.R, MANA.G, MANA.W]),
  theme("abzan", "Abzan", "triple", "White / Black / Green", [MANA.W, MANA.B, MANA.G]),
  theme("jeskai", "Jeskai", "triple", "Blue / Red / White", [MANA.U, MANA.R, MANA.W]),
  theme("sultai", "Sultai", "triple", "Black / Green / Blue", [MANA.B, MANA.G, MANA.U]),
  theme("mardu", "Mardu", "triple", "Red / White / Black", [MANA.R, MANA.W, MANA.B]),
  theme("temur", "Temur", "triple", "Green / Blue / Red", [MANA.G, MANA.U, MANA.R]),

  theme("yore", "Yore", "quad", "No green", [MANA.W, MANA.U, MANA.B, MANA.R]),
  theme("glint", "Glint", "quad", "No white", [MANA.U, MANA.B, MANA.R, MANA.G]),
  theme("dune", "Dune", "quad", "No blue", [MANA.W, MANA.B, MANA.R, MANA.G]),
  theme("ink", "Ink", "quad", "No black", [MANA.W, MANA.U, MANA.R, MANA.G]),
  theme("witch", "Witch", "quad", "No red", [MANA.W, MANA.U, MANA.B, MANA.G]),

  theme("wubrg", "WUBRG", "wubrg", "All five colors", [MANA.W, MANA.U, MANA.B, MANA.R, MANA.G]),
];

export const THEMES: ThemeMeta[] = [...deckAppThemes(), ...MANA_THEMES];

export const THEME_IDS: AppThemeId[] = THEMES.map((item) => item.id);

const THEME_SET = new Set(THEME_IDS);

export function isAppTheme(value: string | null | undefined): value is AppThemeId {
  return !!value && THEME_SET.has(value);
}

export function themeById(id: string | null | undefined): ThemeMeta {
  return THEMES.find((item) => item.id === id) ?? THEMES.find((item) => item.id === STARTER_THEME)!;
}

export function themeLabel(id: AppThemeId): string {
  return themeById(id).label;
}

export const THEME_GROUPS: { id: ThemeGroup; label: string }[] = [
  { id: "deckapp", label: "DeckApp" },
  { id: "mono", label: "Mono" },
  { id: "guild", label: "Guilds" },
  { id: "triple", label: "Triples" },
  { id: "quad", label: "Quads" },
  { id: "wubrg", label: "WUBRG" },
];

export function themesInGroup(group: ThemeGroup): ThemeMeta[] {
  return THEMES.filter((item) => item.group === group);
}
