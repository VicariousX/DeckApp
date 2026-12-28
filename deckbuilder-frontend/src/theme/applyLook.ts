import { applyAccent, type AccentTone } from "./accent";
import { applyButtonWeights, clearButtonStates } from "./buttons";
import { adjustStage, contrast, inkOn } from "./contrast";
import type { AppMode, Look } from "./look";
import type { ColorPaint } from "./paint";
import type { SimpleSlots, ThemeScope } from "./simple";
import { STAGES, withLampTint, type LampTintId } from "./stages";
import { themeById, THEME_IDS, type AppThemeId } from "./themes";

/**
 * The one place that turns a look into page styles. The order matters: button
 * colors are worked out from the stage and accent colors set before them.
 */
export function applyLook(
  look: Pick<Look, "simple" | "mode" | "stage" | "lampTint" | "simpleSlots" | "simpleMotion" | "themeScope" | "buttons">,
  theme: AppThemeId,
  colors: string[],
  paints: ColorPaint[]
) {
  const root = document.documentElement;
  applyStage(look.simple ? "standard" : look.mode, look.stage, theme, look.lampTint, colors);
  const lit = withLampTint(STAGES[look.stage] ?? STAGES[0], look.lampTint);
  const tuned = adjustStage(lit);
  applySimpleSlots(look.simple, colors, look.simpleSlots, lit.surface, tuned.border, tuned.text, look.themeScope);
  root.dataset.simple = look.simple ? "on" : "off";
  root.dataset.themeScope = look.themeScope;
  root.dataset.simpleMotion = look.simpleMotion;
  root.dataset.theme = theme;
  for (const id of THEME_IDS) root.classList.toggle(`theme-${id}`, id === theme);
  const edge = paints.find((paint) => paint.style === "stripes" || paint.style === "bands");
  root.style.setProperty("--control-edge", edge ? edge.color : "transparent");
  applyButtonWeights(look.buttons);
  // Simple mode styles buttons from its five slots, not from the Studio settings.
  if (look.simple) clearButtonStates();
}

function applyStage(mode: AppMode, index: number, theme: AppThemeId, tint: LampTintId, colors?: string[] | null) {
  const root = document.documentElement;
  const stage = withLampTint(STAGES[index] ?? STAGES[0], tint);
  const tone: AccentTone = stage.tone;
  root.dataset.mode = mode;
  root.dataset.stage = stage.id;
  root.dataset.tone = tone;
  root.dataset.skynav = mode === "sky" ? "on" : "off";
  const tuned = adjustStage(stage);
  root.style.setProperty("--color-bg", stage.bg);
  root.style.setProperty("--color-surface", stage.surface);
  root.style.setProperty("--color-surface-alt", stage.surfaceAlt);
  root.style.setProperty("--color-surface-highlight", stage.highlight);
  root.style.setProperty("--color-border", tuned.border);
  root.style.setProperty("--color-border-strong", stage.borderStrong);
  root.style.setProperty("--color-text", tuned.text);
  root.style.setProperty("--color-text-muted", tuned.muted);
  root.style.setProperty("--mid-strength", String(mode === "sky" ? stage.mid * 0.45 : stage.mid));
  const meta = themeById(theme);
  applyAccent(colors?.length ? { ...meta, colors } : meta, tone, tuned.text);
}

const SIMPLE_ROLES = ["deck", "app", "bar", "button", "hover"] as const;

function slotFlag(role: string) {
  return `slot${role[0].toUpperCase()}${role.slice(1)}`;
}

function writeFlow(colors: string[], text: string) {
  let tag = document.getElementById("simple-flow") as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "simple-flow";
    document.head.appendChild(tag);
  }
  const root = document.documentElement;
  const n = Math.max(1, Math.min(5, colors.length));
  root.style.setProperty("--simple-n", String(n));
  root.style.setProperty("--simple-speed", `${Math.max(10, n * 3)}s`);
  if (n < 2) {
    tag.textContent = "";
    root.style.removeProperty("--simple-drift");
    return;
  }
  const tone = (step: number) => colors[((step % n) + n) % n];
  const stops: string[] = [];
  for (let step = 0; step <= n * 2; step += 1) {
    const at = (step / (n * 2)) * 100;
    stops.push(`${tone(step)} ${at}%`);
  }
  const gradient = `linear-gradient(90deg in oklch shorter hue, ${stops.join(", ")})`;
  const frames = Array.from({ length: n + 1 }, (_, step) => {
    const at = (step / n) * 100;
    const color = tone(step);
    return `${at}%{color:${inkOn(color, text)} !important}`;
  });
  const pair = Array.from({ length: n }, (_, step) => {
    const start = (step / n) * 100;
    const hold = step === n - 1 ? 100 : ((step + 1) / n) * 100 - 0.01;
    const color = tone(step);
    const ink = inkOn(color, text);
    return `${start}%,${hold}%{background-color:${color} !important;color:${ink} !important;-webkit-text-fill-color:${ink} !important}`;
  });
  tag.textContent = `:root{--simple-drift:${gradient}}@keyframes simple-ink{${frames.join("")}}@keyframes simple-pair{${pair.join("")}}`;
}

function applySimpleSlots(enabled: boolean, colors: string[], slots: SimpleSlots, surface: string, border: string, text: string, scope: ThemeScope) {
  const root = document.documentElement;
  const count = Math.max(1, colors.length);
  const barChoice = slots[2];
  const barColor = typeof barChoice === "number" ? colors[Math.min(barChoice, count - 1)] ?? surface : surface;
  writeFlow(enabled ? colors : [], text);
  const onButtons = scope === "buttons" || scope === "both";
  SIMPLE_ROLES.forEach((role, index) => {
    const flag = slotFlag(role);
    root.style.removeProperty(`--role-${role}`);
    root.style.removeProperty(`--role-${role}-ink`);
    if (!enabled || !onButtons) {
      delete root.dataset[flag];
      return;
    }
    const choice = slots[index];
    const logo = index < 2;
    const backdrop = logo && typeof barChoice === "number" ? barColor : surface;
    if (choice === "active" && colors.length > 1) {
      root.dataset[flag] = "active";
      return;
    }
    if (choice === "standard" || (logo && choice === "active")) {
      root.dataset[flag] = "standard";
      if (role === "app" && typeof barChoice !== "number") return;
      root.style.setProperty(`--role-${role}`, inkOn(backdrop, text));
      return;
    }
    const color = colors[Math.min(typeof choice === "number" ? choice : 0, count - 1)] ?? colors[0];
    if (logo && color && contrast(color, backdrop) < 3) {
      root.dataset[flag] = "guard";
      root.style.setProperty(`--role-${role}`, color);
      root.style.setProperty(`--role-${role}-ink`, inkOn(backdrop, text));
      return;
    }
    root.dataset[flag] = "color";
    if (!color) return;
    root.style.setProperty(`--role-${role}`, color);
    root.style.setProperty(`--role-${role}-ink`, inkOn(color, text));
  });
  if (!onButtons) return;
  const pick = (choice: (typeof slots)[number], fallback: string) =>
    typeof choice === "number" ? colors[Math.min(choice, count - 1)] ?? fallback : fallback;
  const button = pick(slots[3], colors[0] ?? "#6d5efc");
  const hover = pick(slots[4], colors[1] ?? button);
  const bar = pick(slots[2], colors[0] ?? button);
  const lead = inkOn(button, text);
  root.style.setProperty("--color-accent", button);
  root.style.setProperty("--color-accent-2", hover);
  root.style.setProperty("--color-accent-soft", hover);
  root.style.setProperty("--color-accent-glow", `color-mix(in oklab, ${button} 28%, transparent)`);
  root.style.setProperty("--color-accent-glow-2", `color-mix(in oklab, ${hover} 22%, transparent)`);
  root.style.setProperty("--color-text-accent", typeof slots[0] === "number" ? pick(slots[0], button) : button);
  root.style.setProperty("--color-border-accent", hover);
  root.style.setProperty("--color-on-accent", lead);
  root.style.setProperty("--color-accent-contrast", lead);
  root.style.setProperty("--focus-ring", `0 0 0 2px ${button}`);
  root.style.setProperty("--color-border", `color-mix(in srgb, ${hover} 40%, ${border})`);
  root.style.setProperty("--color-border-strong", `color-mix(in srgb, ${button} 58%, ${border})`);
  root.style.setProperty("--color-surface", `color-mix(in srgb, ${bar} 14%, ${surface})`);
  root.style.setProperty("--color-surface-alt", `color-mix(in srgb, ${hover} 18%, ${surface})`);
}
