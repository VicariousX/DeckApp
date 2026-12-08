export type ButtonShape = "app" | "soft" | "pill" | "sharp";
export type ButtonFill = "app" | "none" | "c1" | "c2" | "c3" | "c4" | "c5";
export type ButtonEffect = "none" | "fade" | "glow" | "raised";
export type ButtonAlive = "static" | "drift";
export type ButtonPhase = "rest" | "hover" | "press";

export type ButtonStateStyle = {
  shape: ButtonShape;
  fill: ButtonFill;
  depth: number;
  effect: ButtonEffect;
  alive: ButtonAlive;
};

export type ButtonLook = {
  speed: number;
  rest: ButtonStateStyle;
  hover: ButtonStateStyle;
  press: ButtonStateStyle;
};

export const BUTTON_PHASES: { id: ButtonPhase; label: string; hint: string }[] = [
  { id: "rest", label: "Visible", hint: "How the button sits on the page." },
  { id: "hover", label: "Hovered", hint: "What changes under the pointer." },
  { id: "press", label: "Clicked", hint: "What changes while it is pressed." },
];

export const BUTTON_SHAPES: { id: ButtonShape; label: string }[] = [
  { id: "app", label: "Page" },
  { id: "soft", label: "Soft" },
  { id: "pill", label: "Pill" },
  { id: "sharp", label: "Sharp" },
];

export const BUTTON_FILLS: { id: ButtonFill; label: string }[] = [
  { id: "app", label: "Page" },
  { id: "none", label: "None" },
  { id: "c1", label: "Color 1" },
  { id: "c2", label: "Color 2" },
  { id: "c3", label: "Color 3" },
  { id: "c4", label: "Color 4" },
  { id: "c5", label: "Color 5" },
];

export const BUTTON_EFFECTS: { id: ButtonEffect; label: string }[] = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade" },
  { id: "glow", label: "Glow" },
  { id: "raised", label: "Raised" },
];

export const BUTTON_ALIVES: { id: ButtonAlive; label: string; hint: string }[] = [
  { id: "static", label: "Static", hint: "Holds the color you picked." },
  { id: "drift", label: "Alive", hint: "Moves through the theme colors." },
];

const PHASE: ButtonStateStyle = {
  shape: "app",
  fill: "app",
  depth: 78,
  effect: "none",
  alive: "static",
};

export const DEFAULT_BUTTONS: ButtonLook = {
  speed: 40,
  rest: { ...PHASE },
  hover: { ...PHASE, depth: 100, effect: "glow" },
  press: { ...PHASE, depth: 100 },
};

export function driftSeconds(speed: number) {
  const t = Math.min(100, Math.max(0, speed)) / 100;
  return 16 - t * 14;
}

const SHAPES = new Set(BUTTON_SHAPES.map((item) => item.id));
const FILLS = new Set(BUTTON_FILLS.map((item) => item.id));
const EFFECTS = new Set(BUTTON_EFFECTS.map((item) => item.id));
const ALIVES = new Set(BUTTON_ALIVES.map((item) => item.id));

function clampDepth(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 78;
}

function readState(value: unknown, fallback: ButtonStateStyle): ButtonStateStyle {
  const raw = value && typeof value === "object" ? (value as Partial<ButtonStateStyle>) : {};
  return {
    shape: SHAPES.has(raw.shape as ButtonShape) ? (raw.shape as ButtonShape) : fallback.shape,
    fill: FILLS.has(raw.fill as ButtonFill) ? (raw.fill as ButtonFill) : fallback.fill,
    depth: clampDepth(raw.depth),
    effect: EFFECTS.has(raw.effect as ButtonEffect) ? (raw.effect as ButtonEffect) : fallback.effect,
    alive: ALIVES.has(raw.alive as ButtonAlive) ? (raw.alive as ButtonAlive) : fallback.alive,
  };
}

function fromLegacy(raw: Partial<ButtonLook> & { blend?: string; form?: string; hover?: string; tempo?: string; motion?: string }): ButtonLook {
  const blend = raw.blend ?? "app";
  const form = raw.form ?? "app";
  const hover = raw.hover ?? (raw.motion === "fade" || raw.motion === "glow" || raw.motion === "fill" ? raw.motion : "none");
  const alive: ButtonAlive = raw.tempo === "drift" || raw.motion === "drift" || raw.motion === "sweep" ? "drift" : "static";
  const shape: ButtonShape = form === "soft" || form === "pill" || form === "sharp" ? form : "app";
  const themed = blend === "solid" || blend === "tint" || blend === "wash" || blend === "glass" || alive === "drift";
  const fill: ButtonFill = blend === "ghost" ? "none" : themed ? "c1" : "app";
  const effect: ButtonEffect = form === "raised" ? "raised" : "none";
  const hoverEffect: ButtonEffect = hover === "glow" ? "glow" : hover === "fade" ? "fade" : effect;
  const hoverFill: ButtonFill = hover === "fill" ? "c1" : fill;
  return {
    speed: clampDepth(raw.speed) === 78 && typeof raw.speed !== "number" ? 40 : typeof raw.speed === "number" ? clampDepth(raw.speed) : 40,
    rest: { shape, fill, depth: themed ? 78 : 78, effect, alive },
    hover: { shape, fill: hoverFill, depth: 100, effect: hoverEffect, alive: "static" },
    press: { shape, fill: hoverFill, depth: 100, effect: "none", alive: "static" },
  };
}

export function readButtonLook(value: unknown): ButtonLook {
  const raw = value && typeof value === "object" ? (value as Partial<ButtonLook> & { blend?: string; rest?: unknown }) : {};
  if (raw.rest && typeof raw.rest === "object") {
    return {
      speed: typeof raw.speed === "number" ? clampDepth(raw.speed) : 40,
      rest: readState(raw.rest, DEFAULT_BUTTONS.rest),
      hover: readState(raw.hover, DEFAULT_BUTTONS.hover),
      press: readState(raw.press, DEFAULT_BUTTONS.press),
    };
  }
  return fromLegacy(raw as Parameters<typeof fromLegacy>[0]);
}

function channels(hex: string): [number, number, number] {
  const raw = hex.replace("#", "").trim();
  const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw.slice(0, 6);
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value) || full.length < 6) return [109, 94, 252];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((part) => {
    const scaled = part / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mixHex(color: string, surface: string, depth: number) {
  const amount = depth / 100;
  const from = channels(color);
  const to = channels(surface);
  const mixed = from.map((channel, index) => Math.round(channel * amount + to[index] * (1 - amount)));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function readVar(root: HTMLElement, name: string, fallback: string) {
  const value = getComputedStyle(root).getPropertyValue(name).trim();
  return value.startsWith("#") ? value : fallback;
}

function fillVariable(fill: ButtonFill) {
  if (fill === "c1") return "--theme-c1";
  if (fill === "c2") return "--theme-c2";
  if (fill === "c3") return "--theme-c3";
  if (fill === "c4") return "--theme-c4";
  if (fill === "c5") return "--theme-c5";
  return "--color-accent";
}

function inkFor(root: HTMLElement, fill: ButtonFill, depth: number, lift = false) {
  if (fill === "none" || fill === "app") return "var(--color-text)";
  const color = readVar(root, fillVariable(fill), "#6d5efc");
  const surface = readVar(root, "--color-surface", "#1c1c20");
  const mixed = mixHex(color, surface, depth);
  const seen = lift ? mixHex("#ffffff", mixed, 42) : mixed;
  return luminance(seen) > 0.4 ? "#1c1a16" : "#f6f4ef";
}

const DATA_KEYS = [
  "btnBlend",
  "btnForm",
  "btnMotion",
  "btnHover",
  "btnTempo",
  "btnShape",
  "btnShapeH",
  "btnShapeP",
  "btnFill",
  "btnFillH",
  "btnFillP",
  "btnAlive",
  "btnAliveH",
  "btnAliveP",
  "btnFx",
  "btnFxH",
  "btnFxP",
] as const;

function paintPhase(root: HTMLElement, state: ButtonStateStyle, suffix: "" | "H" | "P", variable: "" | "-h" | "-p") {
  const shapeKey = suffix ? `btnShape${suffix}` : "btnShape";
  const fillKey = suffix ? `btnFill${suffix}` : "btnFill";
  const aliveKey = suffix ? `btnAlive${suffix}` : "btnAlive";
  const effectKey = suffix ? `btnFx${suffix}` : "btnFx";
  if (state.shape === "app") delete root.dataset[shapeKey];
  else root.dataset[shapeKey] = state.shape;
  if (state.fill === "app" && state.alive !== "drift") delete root.dataset[fillKey];
  else root.dataset[fillKey] = state.fill === "none" && state.alive !== "drift" ? "none" : "theme";
  if (state.alive === "drift") root.dataset[aliveKey] = "drift";
  else root.dataset[aliveKey] = "static";
  if (state.effect === "none") delete root.dataset[effectKey];
  else root.dataset[effectKey] = state.effect;
  const color = state.fill === "none" || state.fill === "app" ? "var(--color-accent)" : `var(${fillVariable(state.fill)})`;
  root.style.setProperty(`--btn-c${variable}`, color);
  root.style.setProperty(`--btn-d${variable}`, `${state.depth}%`);
  const lift = state.effect === "fade";
  root.style.setProperty(`--btn-ink${variable}`, inkFor(root, state.fill, state.depth, lift));
  (["c1", "c2", "c3", "c4", "c5"] as const).forEach((fill, index) => {
    root.style.setProperty(`--btn-ink-${index + 1}${variable}`, inkFor(root, fill, state.depth, lift));
  });
}

export function sampleStyle(state: ButtonStateStyle, speed: number): Record<string, string> {
  const root = document.documentElement;
  const radius = state.shape === "pill" ? "999px" : state.shape === "sharp" ? "2px" : "12px";
  const colorVar = state.fill === "none" || state.fill === "app" ? "var(--color-accent)" : `var(${fillVariable(state.fill)})`;
  const style: Record<string, string> = {
    borderRadius: radius,
    textShadow: "none",
  };
  const lift = state.effect === "fade";
  if (state.alive === "drift") {
    style["--btn-d"] = `${state.depth}%`;
    style["--btn-speed"] = `${driftSeconds(speed)}s`;
    style.background = "transparent";
    style.borderColor = "transparent";
    style.color = inkFor(root, "c1", state.depth, lift);
    (["c1", "c2", "c3", "c4", "c5"] as const).forEach((fill, index) => {
      style[`--btn-ink-${index + 1}`] = inkFor(root, fill, state.depth, lift);
    });
  } else if (state.fill === "none") {
    style.background = "transparent";
    style.color = "var(--color-text)";
    style.borderColor = "var(--color-border)";
  } else if (state.fill === "app") {
    style.background = "var(--color-surface)";
    style.color = "var(--color-text)";
  } else if (state.effect === "fade") {
    style.background = `oklch(from color-mix(in oklch, ${colorVar} ${state.depth}%, var(--color-surface)) calc(l + 0.16) c h)`;
    style.color = inkFor(root, state.fill, state.depth, true);
  } else {
    style.background = `color-mix(in oklch, ${colorVar} ${state.depth}%, var(--color-surface))`;
    style.color = inkFor(root, state.fill, state.depth);
  }
  if (state.effect === "glow") style.boxShadow = `0 0 0 3px color-mix(in oklab, ${colorVar} 50%, transparent)`;
  if (state.effect === "raised") style.boxShadow = "0 8px 16px color-mix(in oklab, #000 32%, transparent)";
  return style;
}

export function applyDriftTrack(count: number) {
  const n = Math.max(1, Math.min(5, Math.round(count) || 1));
  const root = document.documentElement;
  root.style.setProperty("--btn-n", String(n));
  const tone = (slot: number) =>
    `color-mix(in oklch, var(--theme-c${slot}) var(--btn-d, 70%), var(--color-surface))`;
  const stops: string[] = [];
  for (let step = 0; step <= n * 2; step += 1) {
    const at = (step / (n * 2)) * 100;
    stops.push(`${tone((step % n) + 1)} ${at}%`);
  }
  root.style.setProperty("--btn-drift", `linear-gradient(90deg in oklch shorter hue, ${stops.join(", ")})`);
  const frames = Array.from({ length: n + 1 }, (_, step) => {
    const at = (step / n) * 100;
    return `${at}%{color:var(--btn-ink-${(step % n) + 1}) !important}`;
  });
  let tag = document.getElementById("btn-drift-ink");
  if (!(tag instanceof HTMLStyleElement)) {
    tag = document.createElement("style");
    tag.id = "btn-drift-ink";
    document.head.appendChild(tag);
  }
  tag.textContent = `@keyframes button-ink{${frames.join("")}}`;
}

export function applyButtonLook(look: ButtonLook) {
  const root = document.documentElement;
  for (const key of DATA_KEYS) delete root.dataset[key];
  paintPhase(root, look.rest, "", "");
  paintPhase(root, look.hover, "H", "-h");
  paintPhase(root, look.press, "P", "-p");
  root.style.setProperty("--btn-speed", `${driftSeconds(look.speed).toFixed(2)}s`);
}
