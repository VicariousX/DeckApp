import { accentGradient, type ThemeMeta } from "./themes";

export type AccentTone = "light" | "dark";

function luminance(hex: string): number {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw;
  const value = Number.parseInt(full, 16);
  const channel = (part: number) => {
    const scaled = part / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  const red = channel((value >> 16) & 255);
  const green = channel((value >> 8) & 255);
  const blue = channel(value & 255);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** A color from the combination that stays readable on the current base. */
export function readableAccent(colors: string[], tone: AccentTone): string {
  const ranked = [...colors].sort((a, b) => (tone === "dark" ? luminance(b) - luminance(a) : luminance(a) - luminance(b)));
  for (const color of ranked) {
    const light = luminance(color);
    if (tone === "dark" && light > 0.22) return color;
    if (tone === "light" && light < 0.55) return color;
  }
  return tone === "dark" ? "#e7e2d8" : "#1c1a16";
}

export function applyAccent(theme: ThemeMeta, tone: AccentTone) {
  const root = document.documentElement;
  const colors = theme.colors;
  const lead = readableAccent(colors, tone);
  const last = colors[colors.length - 1] ?? lead;
  const average = colors.reduce((sum, color) => sum + luminance(color), 0) / colors.length;
  root.style.setProperty("--color-accent", lead);
  root.style.setProperty("--color-accent-2", colors[1] ?? lead);
  root.style.setProperty("--color-accent-3", colors[2] ?? last);
  root.style.setProperty("--color-accent-soft", last === lead ? colors[0] : last);
  root.style.setProperty("--color-accent-glow", `color-mix(in srgb, ${colors[0]} 34%, transparent)`);
  root.style.setProperty("--color-accent-glow-2", `color-mix(in srgb, ${last} 30%, transparent)`);
  root.style.setProperty("--color-text-accent", lead);
  root.style.setProperty("--color-border-accent", lead);
  root.style.setProperty("--color-on-accent", average > 0.58 ? "#16140f" : "#f6f4ef");
  root.style.setProperty("--color-accent-contrast", average > 0.58 ? "#16140f" : "#f6f4ef");
  root.style.setProperty("--accent-gradient", accentGradient(colors));
  root.style.setProperty("--focus-ring", `0 0 0 2px ${lead}`);
}
