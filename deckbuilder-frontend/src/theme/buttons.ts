import type { SimpleSlots, SlotChoice } from "./simple";
import { contrast, inkOn } from "./contrast";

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
  { id: "rest", label: "Normal", hint: "How it looks most of the time." },
  { id: "hover", label: "Pointed at", hint: "How it looks with the mouse over it." },
  { id: "press", label: "Pressed", hint: "How it looks for the moment it is pressed." },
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

export type ButtonWeight = "primary" | "support" | "quiet";

export type PlainInk = "auto" | "page";

export type PlainStyle = {
  fill: ButtonFill;
  depth: number;
  ink: PlainInk;
};

export type ButtonWeights = Record<ButtonWeight, ButtonLook> & { plain: PlainStyle };

export const BUTTON_WEIGHTS: { id: ButtonWeight; label: string; hint: string }[] = [
  { id: "primary", label: "Main", hint: "The one filled button that leads a page, such as New deck, Save and Play." },
  { id: "support", label: "Other", hint: "The buttons around it, such as Shuffle, Export and Sign out. Tabs and chips copy their shape." },
  { id: "quiet", label: "Text", hint: "Buttons that are only words, such as Cancel and Close." },
];

const QUIET_PHASE: ButtonStateStyle = {
  shape: "app",
  fill: "none",
  depth: 0,
  effect: "none",
  alive: "static",
};

const SUPPORT_PHASE: ButtonStateStyle = {
  shape: "app",
  fill: "none",
  depth: 0,
  effect: "none",
  alive: "static",
};

export const DEFAULT_SUPPORT: ButtonLook = {
  speed: 40,
  rest: { ...SUPPORT_PHASE },
  hover: { ...SUPPORT_PHASE, depth: 16 },
  press: { ...SUPPORT_PHASE, depth: 28 },
};

export const DEFAULT_QUIET: ButtonLook = {
  speed: 40,
  rest: { ...QUIET_PHASE },
  hover: { ...QUIET_PHASE, depth: 1 },
  press: { ...QUIET_PHASE, depth: 1 },
};

export const DEFAULT_PLAIN: PlainStyle = { fill: "c1", depth: 18, ink: "page" };

export const DEFAULT_WEIGHTS: ButtonWeights = {
  primary: DEFAULT_BUTTONS,
  support: DEFAULT_SUPPORT,
  quiet: DEFAULT_QUIET,
  plain: DEFAULT_PLAIN,
};

const SLOT_FILLS = ["c1", "c2", "c3", "c4", "c5"] as const;

function slotFill(choice: SlotChoice): ButtonFill {
  if (typeof choice !== "number") return "c1";
  return SLOT_FILLS[Math.min(4, Math.max(0, choice))];
}

/** The site-wide styles. Their corners and shadows are in styles.css, their buttons in curatedWeights. */
export type SiteStyle = "soft" | "pill" | "sharp" | "glow";

export const SITE_STYLES: { id: SiteStyle; label: string; hint: string }[] = [
  { id: "soft", label: "Soft", hint: "Gentle corners and shadows, outlined buttons." },
  { id: "pill", label: "Round", hint: "Very round everywhere, buttons filled with a tint." },
  { id: "sharp", label: "Crisp", hint: "Square corners and clear lines, no shadows." },
  { id: "glow", label: "Glow", hint: "Panels and main buttons light up in the theme’s color." },
];

export function readSiteStyle(value: unknown): SiteStyle | undefined {
  return SITE_STYLES.find((item) => item.id === value)?.id;
}

const shaped = (look: ButtonLook, shape: ButtonShape): ButtonLook => ({
  ...look,
  rest: { ...look.rest, shape },
  hover: { ...look.hover, shape },
  press: { ...look.press, shape },
});

/** All buttons in a site-wide style, colored from the color slots. */
export function curatedWeights(slots: SimpleSlots, style: SiteStyle = "soft"): ButtonWeights {
  const restFill = slotFill(slots[3]);
  const hoverFill = typeof slots[4] === "number" ? slotFill(slots[4]) : restFill;
  const moving = (choice: SlotChoice): ButtonAlive => (choice === "active" ? "drift" : "static");
  const shape = style === "pill" || style === "sharp" ? style : null;
  const others = (look: ButtonLook) => (shape ? shaped(look, shape) : look);
  const support = { ...others(DEFAULT_SUPPORT) };
  if (style === "pill") {
    support.rest = { ...support.rest, fill: restFill, depth: 22 };
    support.hover = { ...support.hover, fill: restFill, depth: 36 };
    support.press = { ...support.press, fill: restFill, depth: 46 };
  }
  if (style === "glow") support.hover = { ...support.hover, effect: "glow" };
  return {
    primary: {
      speed: 42,
      rest: { shape: shape ?? "soft", fill: restFill, depth: 100, effect: style === "glow" ? "glow" : "none", alive: moving(slots[3]) },
      hover: { shape: shape ?? "soft", fill: hoverFill, depth: 100, effect: "glow", alive: moving(slots[4]) },
      press: { shape: shape ?? "soft", fill: hoverFill, depth: 100, effect: "none", alive: "static" },
    },
    support,
    quiet: others(DEFAULT_QUIET),
    plain: {
      fill: typeof slots[2] === "number" ? slotFill(slots[2]) : "c1",
      depth: 16,
      ink: "page",
    },
  };
}

function readPlain(value: unknown): PlainStyle {
  const raw = value && typeof value === "object" ? (value as Partial<PlainStyle>) : {};
  const depth = typeof raw.depth === "number" && Number.isFinite(raw.depth) ? Math.min(100, Math.max(0, Math.round(raw.depth))) : DEFAULT_PLAIN.depth;
  return {
    fill: FILLS.has(raw.fill as ButtonFill) ? (raw.fill as ButtonFill) : DEFAULT_PLAIN.fill,
    depth,
    ink: raw.ink === "auto" ? "auto" : "page",
  };
}

export function readButtonWeights(value: unknown): ButtonWeights {
  const raw = value && typeof value === "object" ? (value as { primary?: unknown; support?: unknown; quiet?: unknown; plain?: unknown }) : null;
  const plain = readPlain(raw?.plain);
  if (raw?.primary && typeof raw.primary === "object") {
    return {
      primary: readButtonLook(raw.primary),
      support: readButtonLook(raw.support ?? DEFAULT_SUPPORT),
      quiet: readButtonLook(raw.quiet ?? DEFAULT_QUIET),
      plain,
    };
  }
  return {
    primary: readButtonLook(value),
    support: readButtonLook(DEFAULT_SUPPORT),
    quiet: readButtonLook(DEFAULT_QUIET),
    plain,
  };
}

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
  const page = readVar(root, "--color-text", "#1c1a16");
  const mixed = mixHex(color, surface, depth);
  const seen = lift ? mixHex("#ffffff", mixed, 18) : mixed;
  return inkOn(seen, page);
}

const WEIGHT_KEY: Record<ButtonWeight, string> = {
  primary: "primary",
  support: "support",
  quiet: "quiet",
};

function writePhase(root: HTMLElement, weight: ButtonWeight, phase: ButtonPhase, look: ButtonLook) {
  const state = look[phase];
  const painted = describePhase(state, weight);
  const suffix = phase === "rest" ? "" : phase === "hover" ? "-h" : "-p";
  const prefix = `--btn-${WEIGHT_KEY[weight]}`;
  root.style.setProperty(`${prefix}-radius${suffix}`, painted.borderRadius);
  root.style.setProperty(`${prefix}-fill${suffix}`, painted.fill);
  root.style.setProperty(`${prefix}-toward${suffix}`, painted.toward);
  root.style.setProperty(`${prefix}-d${suffix}`, painted.depth);
  root.style.setProperty(`${prefix}-ink${suffix}`, painted.color);
  root.style.setProperty(`${prefix}-speed${suffix}`, `${driftSeconds(look.speed).toFixed(2)}s`);
  root.style.removeProperty(`${prefix}-bg${suffix}`);
  root.style.removeProperty(`${prefix}-border${suffix}`);
  root.style.removeProperty(`${prefix}-shadow${suffix}`);
  for (const [slot, value] of Object.entries(painted.inks)) {
    root.style.setProperty(`${prefix}-slot-${slot}${suffix}`, value);
  }
  const name = `${weight[0].toUpperCase()}${weight.slice(1)}`;
  const flag = phase === "rest" ? "" : phase === "hover" ? "H" : "P";
  root.dataset[`w${name}${flag}`] = painted.alive;
  root.dataset[`w${name}Fx${flag}`] = painted.fx;
  root.dataset[`w${name}Line${flag}`] = painted.line;
}

function applyPlain(root: HTMLElement, plain: PlainStyle) {
  // Page ink keeps its color, so a fill that would hide it gets thinner instead.
  let depth = plain.depth;
  if (plain.ink === "page" && plain.fill !== "none" && plain.fill !== "app") {
    const color = readVar(root, fillVariable(plain.fill), "#6d5efc");
    const surface = readVar(root, "--color-surface", "#1c1c20");
    const text = readVar(root, "--color-text", "#ececf0");
    while (depth > 6 && contrast(text, mixHex(color, surface, depth)) < 5) depth -= 2;
  }
  const painted = describePhase(
    { shape: "app", fill: plain.fill, depth, effect: "none", alive: "static" },
    "quiet",
  );
  const background = plain.fill === "none"
    ? "transparent"
    : `color-mix(in oklab, ${painted.fill} ${painted.depth}, ${painted.toward} calc(100% - ${painted.depth}))`;
  root.style.setProperty("--nav-bg", background);
  root.style.setProperty("--nav-ink", plain.ink === "page" ? "var(--color-text)" : painted.color);
}

export function applyButtonWeights(weights: ButtonWeights) {
  const root = document.documentElement;
  (["primary", "support", "quiet"] as const).forEach((weight) => {
    writePhase(root, weight, "rest", weights[weight]);
    writePhase(root, weight, "hover", weights[weight]);
    writePhase(root, weight, "press", weights[weight]);
  });
  applyPlain(root, weights.plain);
  const [choice, frame] = CHOICE_SHAPES[weights.support.rest.shape];
  root.style.setProperty("--choice-radius", choice);
  root.style.setProperty("--choice-frame", frame);
}

/** Tabs, chips and switches take the shape of the support buttons they sit beside. */
const CHOICE_SHAPES: Record<ButtonShape, [choice: string, frame: string]> = {
  app: ["8px", "10px"],
  soft: ["10px", "12px"],
  pill: ["999px", "999px"],
  sharp: ["2px", "4px"],
};

function radiusFor(shape: ButtonShape) {
  if (shape === "pill") return "999px";
  if (shape === "sharp") return "2px";
  if (shape === "soft") return "12px";
  return "var(--radius-control, 10px)";
}

export function describePhase(state: ButtonStateStyle, weight: ButtonWeight = "primary") {
  const root = document.documentElement;
  const lift = state.effect === "fade";
  let fill = "var(--color-accent)";
  let toward = "var(--color-surface)";
  let line: "none" | "accent" | "border" = "none";
  if (state.fill === "none") {
    toward = "transparent";
    line = weight === "quiet" ? "none" : "accent";
  } else if (state.fill === "app") {
    fill = "var(--color-surface)";
    toward = "var(--color-surface)";
    line = "border";
  } else {
    fill = `var(${fillVariable(state.fill)})`;
  }
  let color = "var(--color-text)";
  if (state.alive === "drift") color = inkFor(root, "c1", state.depth, lift);
  else if (state.fill === "none") color = weight === "quiet" && state.depth === 0 ? "var(--color-text-muted)" : "var(--color-text)";
  else if (state.fill !== "app") color = inkFor(root, state.fill, state.depth, lift);
  const inks: Record<string, string> = {};
  (["c1", "c2", "c3", "c4", "c5"] as const).forEach((slot, index) => {
    inks[String(index + 1)] = inkFor(root, slot, state.depth, lift);
  });
  return {
    borderRadius: radiusFor(state.shape),
    fill,
    toward,
    line,
    fx: lift ? "fade" : state.effect === "fade" ? "none" : state.effect,
    color,
    depth: `${state.depth}%`,
    alive: state.alive,
    inks,
  };
}

export function sampleStyle(state: ButtonStateStyle, speed: number, weight: ButtonWeight = "primary"): Record<string, string> {
  const painted = describePhase(state, weight);
  const style: Record<string, string> = {
    borderRadius: painted.borderRadius,
    color: painted.color,
    "--btn-fill": painted.fill,
    "--btn-toward": painted.toward,
    "--btn-d": painted.depth,
    "--btn-ink": painted.color,
    "--btn-speed": `${driftSeconds(speed)}s`,
  };
  if (state.alive === "drift") {
    for (const [slot, value] of Object.entries(painted.inks)) style[`--btn-ink-${slot}`] = value;
  }
  return style;
}

export function applyDriftTrack(count: number) {
  const n = Math.max(1, Math.min(5, Math.round(count) || 1));
  const root = document.documentElement;
  root.style.setProperty("--btn-n", String(n));
  root.style.removeProperty("--btn-drift");
  const tone = (slot: number) =>
    `color-mix(in oklab, var(--theme-c${slot}) var(--btn-d, 100%), var(--color-surface) calc(100% - var(--btn-d, 100%)))`;
  const stops: string[] = [];
  for (let step = 0; step <= n * 2; step += 1) {
    const at = (step / (n * 2)) * 100;
    stops.push(`${tone((step % n) + 1)} ${at}%`);
  }
  const gradient = `linear-gradient(90deg in oklch shorter hue, ${stops.join(", ")})`;
  const frames = Array.from({ length: n + 1 }, (_, step) => {
    const at = (step / n) * 100;
    return `${at}%{color:var(--btn-ink-${(step % n) + 1}) !important}`;
  });
  const hosts = [
    "button[data-drift]",
    'html[data-w-primary="drift"] .weight-primary',
    'html[data-w-primary-h="drift"] .weight-primary:is(:hover, :focus-visible, [data-phase="hover"])',
    'html[data-w-primary-p="drift"] .weight-primary:is(:active, [data-phase="press"])',
    'html[data-w-support="drift"] .weight-support',
    'html[data-w-support-h="drift"] .weight-support:is(:hover, :focus-visible, [data-phase="hover"])',
    'html[data-w-support-p="drift"] .weight-support:is(:active, [data-phase="press"])',
    'html[data-w-quiet="drift"] .weight-quiet',
    'html[data-w-quiet-h="drift"] .weight-quiet:is(:hover, :focus-visible, [data-phase="hover"])',
    'html[data-w-quiet-p="drift"] .weight-quiet:is(:active, [data-phase="press"])',
  ];
  let tag = document.getElementById("btn-drift-ink");
  if (!(tag instanceof HTMLStyleElement)) {
    tag = document.createElement("style");
    tag.id = "btn-drift-ink";
    document.head.appendChild(tag);
  }
  tag.textContent = `${hosts.join(",")}{--btn-drift:${gradient}}@keyframes button-ink{${frames.join("")}}`;
}
