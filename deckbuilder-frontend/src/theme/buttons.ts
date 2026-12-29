import { contrast, inkOn, mix, standOut } from "./contrast";
import type { SlotChoice } from "./simple";

/** What a button is for. That alone decides its type, whatever page it is on. */
export type ButtonType = "main" | "action" | "icon" | "choice" | "menu";
export type HoverEffect = "color" | "moving" | "outline" | "line" | "bold" | "glow" | "lift";
/** What a button has all the time, on top of its look. */
export type RestEffect = "glow" | "shadow";

/** One look, any number of effects. Colors are numbers in the theme; without one, the theme's own part for it is used. */
export type ButtonDesign = { look: string; rest: RestEffect[]; hover: HoverEffect[]; color?: number; over?: number };
export type ButtonTypes = Record<ButtonType, ButtonDesign>;

type Option<T extends string = string> = { id: T; label: string };

export const BUTTON_TYPES: {
  id: ButtonType;
  label: string;
  hint: string;
  /** What the look changes, when it isn't the button itself. */
  lookLabel?: string;
  looks: Option[];
  /** Named like the looks, so one that appears under the mouse can be the one that stays. */
  hovers: Option<HoverEffect>[];
}[] = [
  {
    id: "main",
    label: "Main",
    hint: "The one filled button that moves you forward, such as Play, Save and New deck.",
    looks: [{ id: "solid", label: "Solid" }, { id: "shaded", label: "Shaded" }, { id: "ring", label: "Ringed" }],
    hovers: [{ id: "color", label: "Color" }, { id: "moving", label: "Moving" }, { id: "glow", label: "Glow" }, { id: "lift", label: "Lift" }],
  },
  {
    id: "action",
    label: "Action",
    hint: "Every other button with words that does something, such as Export, Shuffle and Cancel.",
    looks: [{ id: "outline", label: "Outline" }, { id: "tint", label: "Tint" }, { id: "words", label: "Words only" }],
    hovers: [{ id: "outline", label: "Outline" }, { id: "color", label: "Tint" }, { id: "line", label: "Underline" }, { id: "glow", label: "Glow" }, { id: "lift", label: "Lift" }],
  },
  {
    id: "icon",
    label: "Icon",
    hint: "Small buttons with a symbol and no words, such as undo, more, close, plus and minus.",
    looks: [{ id: "bare", label: "Bare" }, { id: "outline", label: "Outline" }, { id: "tint", label: "Tint" }],
    hovers: [{ id: "outline", label: "Outline" }, { id: "color", label: "Tint" }, { id: "glow", label: "Glow" }, { id: "lift", label: "Lift" }],
  },
  {
    id: "choice",
    label: "Choice",
    hint: "Pick one or switch it on: tabs, filters and colors.",
    lookLabel: "The picked one",
    looks: [{ id: "fill", label: "Filled" }, { id: "line", label: "Underline" }, { id: "outline", label: "Outline" }],
    hovers: [{ id: "color", label: "Filled" }, { id: "line", label: "Underline" }, { id: "outline", label: "Outline" }, { id: "glow", label: "Glow" }, { id: "lift", label: "Lift" }],
  },
  {
    id: "menu",
    label: "Menu",
    hint: "Takes you somewhere: the whole top bar, menus, side menus and back links.",
    lookLabel: "Where you are",
    looks: [{ id: "bold", label: "Bold" }, { id: "fill", label: "Highlight" }, { id: "line", label: "Underline" }],
    hovers: [{ id: "bold", label: "Bold" }, { id: "color", label: "Highlight" }, { id: "line", label: "Underline" }, { id: "glow", label: "Glow" }, { id: "lift", label: "Lift" }],
  },
];

export const RESTS: Option<RestEffect>[] = [
  { id: "glow", label: "Glow" },
  { id: "shadow", label: "Shadow" },
];

/** The corners of the whole site, and how clear its lines are. */
export type Shape = "soft" | "round" | "crisp";
export const SHAPES: { id: Shape; label: string; hint: string }[] = [
  { id: "soft", label: "Soft", hint: "Gentle corners." },
  { id: "round", label: "Round", hint: "Very round corners everywhere." },
  { id: "crisp", label: "Crisp", hint: "Square corners and clear lines." },
];

/** The plate behind the name at the end of the top bar. */
export type LogoShape = "flat" | "crisp" | "soft" | "round" | "slant";
export const LOGO_SHAPES: Option<LogoShape>[] = [
  { id: "flat", label: "Flat" },
  { id: "crisp", label: "Crisp" },
  { id: "soft", label: "Soft" },
  { id: "round", label: "Round" },
  { id: "slant", label: "Slant" },
];

export type PanelEffect = "shadow" | "glow";
export const PANEL_EFFECTS: Option<PanelEffect>[] = [
  { id: "shadow", label: "Shadow" },
  { id: "glow", label: "Glow" },
];

const design = (look: string, hover: HoverEffect[], rest: RestEffect[] = []): ButtonDesign => ({ look, rest, hover });

export const DEFAULT_BUTTONS: ButtonTypes = {
  main: design("solid", ["color", "glow"]),
  action: design("outline", ["color"]),
  icon: design("bare", ["color"]),
  choice: design("fill", ["color"]),
  menu: design("fill", ["color"]),
};

const TYPES = BUTTON_TYPES.map((item) => item.id);
const idIn = <T extends string>(list: readonly Option<T>[], value: unknown) => list.find((item) => item.id === value)?.id;
/** The effects in a list, in the order they are offered. One name by itself also counts, as it was saved for a while. */
function effects<T extends string>(list: readonly Option<T>[], value: unknown): T[] | undefined {
  if (value === undefined) return undefined;
  const names: unknown[] = Array.isArray(value) ? value : [value];
  return list.filter((item) => names.includes(item.id)).map((item) => item.id);
}
const colorNumber = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 5 ? value : undefined);

export const readShape = (value: unknown) => idIn(SHAPES, value);
export const readPanels = (value: unknown) => effects(PANEL_EFFECTS, value);

export function readButtonTypes(value: unknown): ButtonTypes | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<Record<ButtonType, Record<string, unknown>>>;
  return Object.fromEntries(
    BUTTON_TYPES.map(({ id, looks, hovers }) => {
      const base = DEFAULT_BUTTONS[id];
      const own = raw[id] ?? {};
      const hover = effects(hovers, own.hover) ?? base.hover;
      // For a day, glowing and moving were looks of the main button.
      const [glowing, moving] = [id === "main" && own.look === "glow", id === "main" && own.look === "moving"];
      const out: ButtonDesign = {
        look: idIn(looks, own.look) ?? base.look,
        rest: glowing ? ["glow"] : effects(RESTS, own.rest) ?? base.rest,
        hover: moving && !hover.includes("moving") ? ["moving", ...hover] : hover,
      };
      const [color, over] = [colorNumber(own.color), colorNumber(own.over)];
      if (color !== undefined) out.color = color;
      if (over !== undefined) out.over = over;
      return [id, out];
    })
  ) as ButtonTypes;
}

export type Finish = { shape: Shape; logoShape: LogoShape; logoPair: boolean; panels: PanelEffect[]; buttonTypes: ButtonTypes };
export const DEFAULT_FINISH: Finish = { shape: "soft", logoShape: "soft", logoPair: false, panels: ["shadow"], buttonTypes: DEFAULT_BUTTONS };

const tinted = { action: design("tint", ["lift"]), icon: design("tint", ["lift"]) };
/** The four styles there were for a day, which set all of this at once. */
const OLD_STYLES: Record<string, Omit<Finish, "logoShape" | "logoPair">> = {
  soft: DEFAULT_FINISH,
  pill: { shape: "round", panels: ["shadow"], buttonTypes: { ...DEFAULT_BUTTONS, main: design("solid", ["lift"]), ...tinted } },
  sharp: {
    shape: "crisp",
    panels: [],
    buttonTypes: {
      main: design("solid", ["color"]),
      action: design("outline", ["color"]),
      icon: design("outline", ["color"]),
      choice: design("line", ["color"]),
      menu: design("line", ["color"]),
    },
  },
  glow: {
    shape: "soft",
    panels: ["glow"],
    buttonTypes: {
      main: design("solid", ["glow"], ["glow"]),
      action: design("outline", ["glow"]),
      icon: design("bare", ["glow"]),
      choice: design("outline", ["color"]),
      menu: design("bold", ["color"]),
    },
  },
};

/** Shape, panels and buttons from a saved look, whichever way it kept them. Undefined if it never chose any. */
export function readFinish(all: Record<string, unknown>, edited: boolean): Finish | undefined {
  const old = OLD_STYLES[String(all.style)] ?? OLD_STYLES[String(all.buttonStyle)];
  const base = edited && all.buttons ? fromOldButtons(all.buttons) : old;
  const corners: Record<string, Shape> = { soft: "soft", round: "round", square: "crisp" };
  const shape = readShape(all.shape) ?? corners[String(all.corners)] ?? base?.shape;
  const panels = readPanels(all.panels) ?? old?.panels;
  const buttonTypes = readButtonTypes(all.buttonTypes) ?? base?.buttonTypes;
  const logoShape = idIn(LOGO_SHAPES, all.logoShape);
  if (!shape && !logoShape && typeof all.logoPair !== "boolean" && !panels && !buttonTypes) return undefined;
  // Until it had a shape of its own, the name's plate took the site's.
  return { shape: shape ?? "soft", logoShape: logoShape ?? shape ?? "soft", logoPair: all.logoPair === true, panels: panels ?? DEFAULT_FINISH.panels, buttonTypes: buttonTypes ?? DEFAULT_BUTTONS };
}

type OldState = { shape?: string; fill?: string; effect?: string; alive?: string };
type OldLook = { rest?: OldState; hover?: OldState; form?: string; tempo?: string };

/** The closest match for buttons made in the editor there was until December 2026, which set each state by hand. */
export function fromOldButtons(value: unknown): Omit<Finish, "logoShape" | "logoPair"> {
  const raw = (value && typeof value === "object" ? value : {}) as { primary?: OldLook; support?: OldLook } & OldLook;
  const main: OldLook = raw.primary ?? raw;
  const shape = main.rest?.shape ?? main.form;
  const effect = (look: OldLook | undefined): HoverEffect => {
    const name = look?.hover?.effect;
    return name === "glow" ? "glow" : name === "raised" ? "lift" : "color";
  };
  const moving = main.rest?.alive === "drift" || main.tempo === "drift";
  const look = raw.support?.rest?.fill && raw.support.rest.fill !== "none" ? "tint" : null;
  return {
    shape: shape === "pill" ? "round" : shape === "sharp" ? "crisp" : "soft",
    panels: DEFAULT_FINISH.panels,
    buttonTypes: {
      ...DEFAULT_BUTTONS,
      main: design("solid", [...(moving ? ["moving" as const] : []), effect(main)], main.rest?.effect === "glow" ? ["glow"] : []),
      action: design(look ?? "outline", [effect(raw.support)]),
      icon: design(look ?? "bare", ["color"]),
    },
  };
}

type Paint = {
  colors: string[];
  /** The color slots for the bar, the main button and hovering. */
  slots: [bar: SlotChoice, button: SlotChoice, hover: SlotChoice];
  /** Whether the theme colors the buttons at all. */
  themed: boolean;
  bg: string;
  surface: string;
  text: string;
};

/** Every color a type of button can take, worked out so that its label can be read. */
export function buttonColors(type: ButtonType, own: Pick<ButtonDesign, "color" | "over">, { colors, slots, themed, bg, surface, text }: Paint): Record<string, string> {
  const pick = (choice: SlotChoice, fallback: string) =>
    typeof choice === "number" ? colors[Math.min(choice, colors.length - 1)] ?? fallback : fallback;
  const picks = type === "choice" || type === "menu";
  const fill = themed ? pick(own.color ?? slots[picks ? 0 : 1], colors[0]) : text;
  const hover = themed ? pick(own.over ?? slots[2], colors[1] ?? fill) : mix(text, bg, 0.3);
  const ink = inkOn(fill, text);
  const fillHover = contrast(hover, fill) >= 1.25 ? hover : mix(fill, ink, 0.2);
  /** As much of a color as the text on it can take. */
  const wash = (color: string, most: number) => {
    let amount = most;
    while (amount > 0.06 && contrast(text, mix(surface, color, amount)) < 5) amount -= 0.02;
    const washed = mix(surface, color, amount);
    // White on a white panel shows nothing, so some of the text color stands in.
    return contrast(washed, surface) >= 1.08 ? washed : mix(surface, text, most / 2);
  };
  return {
    "--btn-fill": fill,
    "--btn-ink": ink,
    // The low end of a shaded button moves away from its label, so the label only gets clearer.
    "--btn-deep": mix(fill, contrast(ink, "#000000") > contrast(ink, "#ffffff") ? "#000000" : "#ffffff", 0.32),
    "--btn-fill-hover": fillHover,
    "--btn-ink-hover": inkOn(fillHover, text),
    // The outline of a main button. Clear, unless its color would melt into the page.
    "--fill-edge": contrast(fill, bg) >= 3 ? "transparent" : standOut(fill, text, [bg], 3),
    "--btn-line-own": own.color === undefined || !themed ? "var(--btn-line)" : standOut(fill, text, [bg, surface], 3),
    "--btn-mark": standOut(own.color === undefined ? hover : fill, text, [bg, surface], 3),
    "--btn-line-hover": standOut(hover, text, [bg, surface], 3),
    "--btn-tint": wash(fill, 0.26),
    "--btn-tint-hover": wash(hover, 0.44),
    "--btn-wash": wash(hover, 0.2),
    "--btn-shine": standOut(fill, text, [bg], 2),
    "--btn-shine-hover": standOut(hover, text, [bg], 2),
    "--btn-picked-line": own.color === undefined || !themed ? text : standOut(fill, text, [bg, surface], 3),
    "--btn-picked": wash(fill, own.color === undefined ? 0.16 : 0.34),
  };
}

export function applyFinish({ shape, logoShape, panels, buttonTypes }: Omit<Finish, "logoPair">, paint: Paint) {
  const root = document.documentElement;
  root.dataset.shape = shape;
  root.dataset.logoShape = logoShape;
  root.dataset.panels = panels.join(" ");
  let tag = document.getElementById("button-colors") as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "button-colors";
    document.head.appendChild(tag);
  }
  tag.textContent = TYPES.map((type) => {
    const { look, rest, hover, ...own } = buttonTypes[type];
    const name = `${type[0].toUpperCase()}${type.slice(1)}`;
    root.dataset[`look${name}`] = look;
    root.dataset[`rest${name}`] = rest.join(" ");
    root.dataset[`hover${name}`] = hover.join(" ");
    const colors = Object.entries(buttonColors(type, own, paint)).map(([key, value]) => `${key}:${value}`);
    return `.btn-${type}{${colors.join(";")}}`;
  }).join("");
  root.style.setProperty("--nav-bg", buttonColors("choice", {}, paint)["--btn-picked"]);
  root.style.setProperty("--nav-ink", paint.text);
}
