import { applyAccent, writeAccent, type AccentTone } from "./accent";
import { applyButtonWeights, clearButtonStates } from "./buttons";
import { adjustStage, contrast, inkOn, mix, standOut } from "./contrast";
import type { AppMode, Look } from "./look";
import { litStage, ribbonOf, washOf } from "./cast";
import { mutedOver } from "./scene";
import type { SimpleSlots, ThemeScope } from "./simple";
import type { Stage } from "./stages";
import { themeById, THEME_IDS, type AppThemeId } from "./themes";

/**
 * The one place that turns a look into page styles. The order matters: button
 * colors are worked out from the stage and accent colors set before them.
 */
export function applyLook(
  look: Pick<Look, "simple" | "scene" | "mode" | "stage" | "lampTint" | "simpleSlots" | "simpleMotion" | "themeScope" | "buttons">,
  theme: AppThemeId,
  colors: string[]
) {
  const root = document.documentElement;
  const onPage = look.themeScope === "background" || look.themeScope === "both";
  const onButtons = look.themeScope === "buttons" || look.themeScope === "both";
  const lit = litStage(look.stage, look.lampTint, onPage ? colors : undefined);
  applyStage(look.simple ? "standard" : look.mode, lit, theme, colors);
  root.style.setProperty("--theme-wash", washOf(colors, lit));
  root.style.setProperty("--theme-ribbon", onButtons ? ribbonOf(colors, look.simple ? look.simpleSlots[2] : "standard") : "none");
  const tuned = adjustStage(lit);
  if (!look.simple && onPage && look.mode === "standard") {
    root.style.setProperty("--color-text-muted", mutedOver(look.scene, colors, { bg: lit.bg, text: tuned.text, muted: tuned.muted }));
  }
  applySimpleSlots(look.simple, colors, look.simpleSlots, { ...lit, border: tuned.border, text: tuned.text }, look.themeScope);
  root.dataset.simple = look.simple ? "on" : "off";
  root.dataset.themeScope = look.themeScope;
  root.dataset.simpleMotion = look.simpleMotion;
  root.dataset.theme = theme;
  for (const id of THEME_IDS) root.classList.toggle(`theme-${id}`, id === theme);
  applyButtonWeights(look.buttons);
  root.style.setProperty("--fill-edge", fillEdge(look, colors, lit.bg, tuned.text));
  // Simple mode styles buttons from its five slots, not from the Studio settings.
  if (look.simple) clearButtonStates();
}

/** The outline of a main button. Clear, unless its color would melt into the page. */
function fillEdge(look: Pick<Look, "simple" | "simpleSlots" | "buttons">, colors: string[], bg: string, text: string) {
  const { fill, depth } = look.buttons.primary.rest;
  const slot = look.simple ? look.simpleSlots[3] : Number(fill.slice(1)) - 1;
  if (typeof slot !== "number" || Number.isNaN(slot)) return "transparent";
  const color = colors[Math.min(slot, colors.length - 1)];
  const painted = look.simple ? color : mix(bg, color, depth / 100);
  return contrast(painted, bg) >= 3 ? "transparent" : standOut(painted, text, [bg], 3);
}

function applyStage(mode: AppMode, stage: Stage, theme: AppThemeId, colors?: string[] | null) {
  const root = document.documentElement;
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
  applyAccent(colors?.length ? { ...meta, colors } : meta, tone, tuned.text, [stage.bg, stage.surface]);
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
    return `${at}%{color:${inkOn(tone(step), text)}}`;
  });
  const pair = Array.from({ length: n }, (_, step) => {
    const start = (step / n) * 100;
    const hold = step === n - 1 ? 100 : ((step + 1) / n) * 100 - 0.01;
    const color = tone(step);
    const ink = inkOn(color, text);
    return `${start}%,${hold}%{--live-fill:${color};--live-ink:${ink}}`;
  });
  tag.textContent = `:root{--simple-drift:${gradient}}@keyframes simple-ink{${frames.join("")}}@keyframes simple-pair{${pair.join("")}}`;
}

/** A color that would vanish behind the name gives way to plain ink. */
function nameOn(background: string, color: string | undefined, text: string) {
  return color && contrast(color, background) >= 4.5 ? color : inkOn(background, text);
}

function applySimpleSlots(enabled: boolean, colors: string[], slots: SimpleSlots, stage: Stage, scope: ThemeScope) {
  const root = document.documentElement;
  const { surface, border, text } = stage;
  const count = Math.max(1, colors.length);
  const barChoice = slots[2];
  const barColor = typeof barChoice === "number" ? colors[Math.min(barChoice, count - 1)] ?? surface : surface;
  writeFlow(enabled ? colors : [], text);
  const onButtons = scope === "buttons" || scope === "both";
  SIMPLE_ROLES.forEach((role, index) => {
    const flag = slotFlag(role);
    root.style.removeProperty(`--role-${role}`);
    root.style.removeProperty(`--role-${role}-ink`);
    root.style.removeProperty(`--page-${role}`);
    if (!enabled || !onButtons) {
      delete root.dataset[flag];
      return;
    }
    const choice = slots[index];
    if (choice === "active" && colors.length > 1) {
      root.dataset[flag] = "active";
      return;
    }
    const color = typeof choice === "number" ? colors[Math.min(choice, count - 1)] ?? colors[0] : index < 2 ? undefined : colors[0];
    if (index < 2) {
      // The name sits on the bar, and on the page itself on the landing screen.
      root.dataset[flag] = color ? "color" : "standard";
      root.style.setProperty(`--role-${role}`, nameOn(barColor, color, text));
      root.style.setProperty(`--page-${role}`, nameOn(stage.bg, color, text));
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
  const strong = mix(border, button, 0.58);
  const page = [stage.bg, mix(surface, bar, 0.14)];
  writeAccent(button, text, page);
  root.style.setProperty("--color-text-accent", standOut(hover, text, page, 4.5));
  root.style.setProperty("--color-accent-2", hover);
  root.style.setProperty("--color-accent-soft", hover);
  root.style.setProperty("--color-accent-glow-2", `color-mix(in oklab, ${hover} 22%, transparent)`);
  root.style.setProperty("--color-border-accent", hover);
  root.style.setProperty("--color-border", standOut(mix(border, hover, 0.4), text, page, 2));
  root.style.setProperty("--color-border-strong", standOut(strong, text, page, 3));
  root.style.setProperty("--color-surface", page[1]);
  root.style.setProperty("--color-surface-alt", mix(surface, hover, 0.18));
}
