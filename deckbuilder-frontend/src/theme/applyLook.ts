import { applyAccent, writeAccent, type AccentTone } from "./accent";
import { applyFinish } from "./buttons";
import { adjustStage, contrast, inkOn, mix, standOut } from "./contrast";
import type { AppMode, Look } from "./look";
import { litStage, ribbonOf } from "./cast";
import { mutedOver } from "./scene";
import { onButtons, onPage, type SimpleSlots, type ThemeScope } from "./simple";
import type { Stage } from "./stages";
import { themeById, THEME_IDS, type AppThemeId } from "./themes";

/**
 * The one place that turns a look into page styles. The order matters: button
 * colors are worked out from the stage and accent colors set before them.
 */
export function applyLook(
  look: Pick<Look, "backdrop" | "scene" | "mode" | "stage" | "lampTint" | "simpleSlots" | "themeScope" | "shape" | "panels" | "buttonTypes">,
  theme: AppThemeId,
  colors: string[]
) {
  const root = document.documentElement;
  const lit = litStage(look.stage, look.lampTint, onPage(look.themeScope) ? colors : undefined);
  applyStage(look.mode, lit, theme, colors);
  root.style.setProperty("--theme-ribbon", onButtons(look.themeScope) ? ribbonOf(colors, look.simpleSlots[2]) : "none");
  const tuned = adjustStage(lit);
  if (look.backdrop !== "plain" && onPage(look.themeScope) && look.mode === "standard") {
    root.style.setProperty("--color-text-muted", mutedOver(look.scene, colors, { bg: lit.bg, text: tuned.text, muted: tuned.muted }));
  }
  applySlots(colors, look.simpleSlots, { ...lit, border: tuned.border, text: tuned.text }, look.themeScope);
  // Crisp draws every line as clearly as the ones around fields.
  if (look.shape === "crisp") root.style.setProperty("--color-border", root.style.getPropertyValue("--color-border-strong"));
  root.dataset.themeScope = look.themeScope;
  root.dataset.theme = theme;
  for (const id of THEME_IDS) root.classList.toggle(`theme-${id}`, id === theme);
  const [, , bar, button, hover] = look.simpleSlots;
  applyFinish(look, {
    colors,
    slots: [bar, button, hover],
    themed: onButtons(look.themeScope),
    bg: lit.bg,
    surface: root.style.getPropertyValue("--color-surface"),
    text: tuned.text,
  });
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

const SLOT_ROLES = ["deck", "app", "bar", "button", "hover"] as const;

function slotFlag(role: string) {
  return `slot${role[0].toUpperCase()}${role.slice(1)}`;
}

const PLATES = ["#f6f4ef", "#14161c"];

/** The colors one after another, twice over so that the start and the end meet. */
function driftOf(colors: string[]) {
  const n = colors.length;
  const stops = Array.from({ length: n * 2 + 1 }, (_, step) => `${colors[step % n]} ${(step / (n * 2)) * 100}%`);
  return `linear-gradient(90deg in oklch shorter hue, ${stops.join(", ")})`;
}

/**
 * The theme's colors on the move, for a live bar and a moving button. Several of them are in view
 * at once, so one ink has to work on all: each color is deepened, or lightened, just enough for it.
 */
export function liveColors(colors: string[]) {
  const [light, dark] = PLATES.map((ink) => {
    const away = contrast(ink, "#000000") > contrast(ink, "#ffffff") ? "#000000" : "#ffffff";
    return { ink, colors: colors.map((color) => standOut(color, away, [ink], 5.2)) };
  });
  const kept = (set: typeof light) => set.colors.filter((color, index) => color === colors[index]).length;
  return kept(light) >= kept(dark) ? light : dark;
}

function writeFlow(colors: string[]) {
  const root = document.documentElement;
  const n = Math.max(1, Math.min(5, colors.length));
  root.style.setProperty("--simple-n", String(n));
  root.style.setProperty("--simple-speed", `${Math.max(10, n * 3)}s`);
  if (n < 2) {
    root.style.removeProperty("--live-drift");
    return;
  }
  const live = liveColors(colors.slice(0, n));
  root.style.setProperty("--live-drift", driftOf(live.colors));
  root.style.setProperty("--live-ink", live.ink);
}

/**
 * The plate behind the name, and the name's two colors. The plate looks like the page if both colors
 * show on that, or else it is the dark or light one they show on best. What still falls short, such
 * as black next to white, is moved just far enough.
 */
export function logoColors(colors: string[], [deck, app]: SimpleSlots, page: string, text: string) {
  const wanted = [deck, app].map((choice) =>
    choice === "active" ? colors : typeof choice === "number" ? colors.slice(Math.min(choice, colors.length - 1)).slice(0, 1) : []
  );
  const worst = (plate: string) => Math.min(21, ...wanted.flat().map((color) => contrast(color, plate)));
  const plate = worst(page) >= 3 ? page : [page, ...PLATES].reduce((best, next) => (worst(next) > worst(best) ? next : best));
  const ink = inkOn(plate, text);
  const fit = (list: string[]) => list.map((color) => standOut(color, ink, [plate], 3));
  return { plate, deck: fit(wanted[0])[0] ?? ink, app: fit(wanted[1])[0] ?? ink, all: fit(colors) };
}

function applySlots(colors: string[], slots: SimpleSlots, stage: Stage, scope: ThemeScope) {
  const root = document.documentElement;
  const { surface, border, text } = stage;
  const count = Math.max(1, colors.length);
  const shown = onButtons(scope);
  writeFlow(shown ? colors : []);
  const logo = logoColors(colors, shown ? slots : ["standard", "standard", ...slots.slice(2)] as SimpleSlots, stage.bg, text);
  root.style.setProperty("--logo-plate", logo.plate);
  if (logo.all.length) root.style.setProperty("--logo-drift", driftOf(logo.all.slice(0, 5)));
  SLOT_ROLES.forEach((role, index) => {
    const flag = slotFlag(role);
    root.style.removeProperty(`--role-${role}`);
    root.style.removeProperty(`--role-${role}-ink`);
    if (!shown) {
      delete root.dataset[flag];
      if (index < 2) root.style.setProperty(`--role-${role}`, logo.deck);
      return;
    }
    const choice = slots[index];
    if (choice === "active" && colors.length > 1) {
      root.dataset[flag] = "active";
      return;
    }
    const color = typeof choice === "number" ? colors[Math.min(choice, count - 1)] ?? colors[0] : index < 2 ? undefined : colors[0];
    if (index < 2) {
      root.dataset[flag] = color ? "color" : "standard";
      root.style.setProperty(`--role-${role}`, index ? logo.app : logo.deck);
      return;
    }
    root.dataset[flag] = choice === "standard" ? "standard" : "color";
    // Without a color the bar goes back to the stylesheet's own.
    if (choice === "standard" || !color) return;
    root.style.setProperty(`--role-${role}`, color);
    root.style.setProperty(`--role-${role}-ink`, inkOn(color, text));
  });
  if (!shown) return;
  const pick = (choice: (typeof slots)[number], fallback: string) =>
    typeof choice === "number" ? colors[Math.min(choice, count - 1)] ?? fallback : fallback;
  const button = pick(slots[3], colors[0] ?? "#6d5efc");
  const hover = pick(slots[4], colors[1] ?? button);
  const bar = slots[2] === "standard" ? surface : pick(slots[2], colors[0] ?? button);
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
