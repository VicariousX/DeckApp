import type { Stage } from "./stages";

const DARK_INK = "#1c1a16";
const LIGHT_INK = "#f6f4ef";

function channels(hex: string): [number, number, number] {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((part) => {
    const scaled = part / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const left = luminance(a);
  const right = luminance(b);
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

export function mix(from: string, to: string, amount: number): string {
  const a = channels(from);
  const b = channels(to);
  const mixed = a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function liftUntil(color: string, toward: string, background: string, minimum: number, cap: number): string {
  if (contrast(color, background) >= minimum) return color;
  let best = color;
  for (let amount = 0.12; amount <= cap + 0.001; amount += 0.08) {
    best = mix(color, toward, amount);
    if (contrast(best, background) >= minimum) return best;
  }
  return best;
}

function ink(background: string, preferred: string, minimum: number): string {
  if (contrast(preferred, background) >= minimum) return preferred;
  const dark = contrast(DARK_INK, background);
  const light = contrast(LIGHT_INK, background);
  if (Math.max(dark, light) >= minimum) return dark >= light ? DARK_INK : LIGHT_INK;
  // On a mid tone the soft inks fall short. Black or white always reaches 4.5.
  return contrast("#000000", background) >= contrast("#ffffff", background) ? "#000000" : "#ffffff";
}

/**
 * Nudge only the type and borders that sit on the stage.
 * Returns the values. The provider is the only writer.
 */
export function adjustStage(stage: Stage): { text: string; muted: string; border: string } {
  const text = ink(stage.bg, stage.text, 4.5);
  return {
    text,
    muted: liftUntil(stage.muted, text, stage.surface, 4.5, 0.4),
    border: liftUntil(stage.border, text, stage.surface, 3, 0.55),
  };
}

/** The color itself, or the nearest shade toward the ink that stands out from every one of the backgrounds. */
export function standOut(color: string, ink: string, backgrounds: string[], minimum: number): string {
  return backgrounds.reduce((best, background) => liftUntil(best, ink, background, minimum, 1), color);
}

/** Ink that stays readable on an accent fill. The theme color itself is never replaced. */
export function inkOn(background: string, preferred: string): string {
  return ink(background, preferred, 4.5);
}
