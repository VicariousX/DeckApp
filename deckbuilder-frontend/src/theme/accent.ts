import { type ThemeMeta } from "./themes";
import { applyDriftTrack } from "./buttons";
import { inkOn, standOut } from "./contrast";

export type AccentTone = "light" | "dark";

function luminance(hex: string): number {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw;
  const value = Number.parseInt(full, 16);
  const channel = (part: number) => {
    const scaled = part / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((value >> 16) & 255) +
    0.7152 * channel((value >> 8) & 255) +
    0.0722 * channel(value & 255)
  );
}

export function readableAccent(colors: string[], tone: AccentTone): string {
  const ranked = [...colors].sort((a, b) => (tone === "dark" ? luminance(b) - luminance(a) : luminance(a) - luminance(b)));
  for (const color of ranked) {
    const light = luminance(color);
    if (tone === "dark" && light > 0.22) return color;
    if (tone === "light" && light < 0.5) return color;
  }
  return tone === "dark" ? "#e7e2d8" : "#1c1a16";
}

/** A surface tint, not a stripe. Labels stay readable on buttons and bars. */
function chromeGradient(colors: string[]): string {
  const first = colors[0] ?? "#6d5efc";
  const last = colors[colors.length - 1] ?? first;
  return `linear-gradient(135deg in oklch shorter hue, color-mix(in oklch, ${first} 22%, var(--color-surface)), color-mix(in oklch, ${last} 16%, var(--color-surface)))`;
}

/**
 * The accent for fills, lines and text. The theme color is kept where it can be
 * seen, and shaded toward the ink where it would melt into the page.
 */
export function writeAccent(color: string, ink: string, backgrounds: string[]) {
  const root = document.documentElement;
  const accent = standOut(color, ink, backgrounds, 3);
  const onAccent = inkOn(accent, ink);
  root.style.setProperty("--color-accent", accent);
  root.style.setProperty("--color-text-accent", standOut(color, ink, backgrounds, 4.5));
  root.style.setProperty("--color-on-accent", onAccent);
  root.style.setProperty("--color-accent-contrast", onAccent);
  root.style.setProperty("--color-accent-glow", `color-mix(in oklab, ${accent} 28%, transparent)`);
  root.style.setProperty("--focus-ring", `0 0 0 2px ${accent}`);
}

export function applyAccent(theme: ThemeMeta, tone: AccentTone, ink: string, backgrounds: string[]): string {
  const root = document.documentElement;
  const colors = theme.colors;
  const lead = readableAccent(colors, tone);
  const last = colors[colors.length - 1] ?? lead;
  writeAccent(lead, ink, backgrounds);
  root.style.setProperty("--color-accent-2", colors[1] ?? lead);
  root.style.setProperty("--color-accent-3", colors[2] ?? last);
  root.style.setProperty("--color-accent-soft", last === lead ? (colors[0] ?? lead) : last);
  root.style.setProperty("--color-accent-glow-2", `color-mix(in oklab, ${last} 22%, transparent)`);
  root.style.setProperty("--color-border-accent", lead);
  root.style.setProperty("--accent-gradient", chromeGradient(colors));
  colors.slice(0, 5).forEach((color, index) => {
    root.style.setProperty(`--theme-c${index + 1}`, color);
  });
  for (let index = colors.length; index < 5; index += 1) {
    root.style.setProperty(`--theme-c${index + 1}`, colors[colors.length - 1] ?? lead);
  }
  applyDriftTrack(colors.length || 1);
  return lead;
}
