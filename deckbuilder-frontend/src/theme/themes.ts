/** Accents only. Surfaces come from the mode, not the theme. */

export type ThemeGroup = "signature" | "realm" | "guild";

export type AppThemeId =
  | "premium"
  | "arcane"
  | "ember"
  | "frost"
  | "verdant"
  | "nocturne"
  | "azorius"
  | "dimir"
  | "rakdos"
  | "gruul"
  | "selesnya"
  | "orzhov"
  | "izzet"
  | "golgari"
  | "boros"
  | "simic";

export type ThemeMeta = {
  id: AppThemeId;
  label: string;
  group: ThemeGroup;
  blurb: string;
  swatch: string;
};

function pair(a: string, b: string) {
  return `linear-gradient(135deg, ${a} 0 46%, ${b} 54% 100%)`;
}

export const THEMES: ThemeMeta[] = [
  { id: "premium", label: "Premium", group: "signature", blurb: "Gold and oxblood", swatch: pair("#e6c36a", "#a33b4a") },
  { id: "arcane", label: "Arcane", group: "signature", blurb: "Violet and teal", swatch: pair("#a78bfa", "#2ec4b6") },
  { id: "ember", label: "Ember", group: "realm", blurb: "Flame and amber", swatch: pair("#ff6a3d", "#ffc14d") },
  { id: "frost", label: "Frost", group: "realm", blurb: "Ice and lilac", swatch: pair("#7ecbff", "#b7a6ff") },
  { id: "verdant", label: "Verdant", group: "realm", blurb: "Leaf and sap", swatch: pair("#6ecf6a", "#e2b84a") },
  { id: "nocturne", label: "Nocturne", group: "realm", blurb: "Silver and indigo", swatch: pair("#c5cedd", "#6d7cff") },
  { id: "azorius", label: "Azorius", group: "guild", blurb: "White and blue", swatch: pair("#f4efe2", "#4c8fe0") },
  { id: "dimir", label: "Dimir", group: "guild", blurb: "Blue and violet", swatch: pair("#6ea8ff", "#9b8cff") },
  { id: "rakdos", label: "Rakdos", group: "guild", blurb: "Red and gold", swatch: pair("#ff4d5a", "#e8b15a") },
  { id: "gruul", label: "Gruul", group: "guild", blurb: "Red and green", swatch: pair("#e85d2c", "#6dbb3a") },
  { id: "selesnya", label: "Selesnya", group: "guild", blurb: "Green and white", swatch: pair("#7dce6a", "#f0e6c2") },
  { id: "orzhov", label: "Orzhov", group: "guild", blurb: "White and purple", swatch: pair("#f3ead8", "#b79cff") },
  { id: "izzet", label: "Izzet", group: "guild", blurb: "Blue and red", swatch: pair("#3aa0e8", "#ff5a3c") },
  { id: "golgari", label: "Golgari", group: "guild", blurb: "Green and purple", swatch: pair("#6aaa4a", "#b794f6") },
  { id: "boros", label: "Boros", group: "guild", blurb: "Red and white", swatch: pair("#ff6a3c", "#f6e7cf") },
  { id: "simic", label: "Simic", group: "guild", blurb: "Green and blue", swatch: pair("#3ecf9a", "#3aa0e8") },
];

export const THEME_IDS = THEMES.map((t) => t.id);

export function isAppTheme(v: string | null | undefined): v is AppThemeId {
  return !!v && (THEME_IDS as string[]).includes(v);
}

export function themeLabel(id: AppThemeId): string {
  return THEMES.find((t) => t.id === id)?.label ?? id;
}

export const THEME_GROUPS: { id: ThemeGroup; label: string }[] = [
  { id: "signature", label: "Signature" },
  { id: "realm", label: "Realms" },
  { id: "guild", label: "Guilds" },
];

export function themesInGroup(group: ThemeGroup): ThemeMeta[] {
  return THEMES.filter((t) => t.group === group);
}
