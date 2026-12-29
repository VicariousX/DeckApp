import { contrast, inkOn, mix, standOut } from "./contrast";
import type { SlotChoice } from "./simple";

/** What a button is for. That alone decides its type, whatever page it is on. */
export type ButtonType = "main" | "action" | "icon" | "choice" | "menu";

export type HoverEffect = "none" | "color" | "glow" | "lift";
export type Corners = "soft" | "round" | "square";

const LOOKS = {
  main: ["solid", "glow", "moving"],
  action: ["outline", "tint", "words"],
  icon: ["bare", "outline", "tint"],
  choice: ["fill", "line", "outline"],
  menu: ["bold", "fill", "line"],
} as const;

export type ButtonLookOf<T extends ButtonType> = (typeof LOOKS)[T][number];
export type ButtonTypes = { [T in ButtonType]: { look: ButtonLookOf<T>; hover: HoverEffect } };

const LOOK_LABELS: Record<string, string> = {
  solid: "Solid",
  glow: "Glow",
  moving: "Moving",
  outline: "Outline",
  tint: "Tint",
  words: "Words only",
  bare: "Bare",
  fill: "Filled",
  line: "Underline",
  bold: "Bold",
};

export const BUTTON_TYPES: { id: ButtonType; label: string; hint: string; /** What the look changes, when it isn't the button itself. */ lookLabel?: string }[] = [
  { id: "main", label: "Main", hint: "The one filled button that moves you forward, such as Play, Save and New deck." },
  { id: "action", label: "Action", hint: "Every other button with words that does something, such as Export, Shuffle and Cancel." },
  { id: "icon", label: "Icon", hint: "Small buttons with a symbol and no words, such as undo, more, close, plus and minus." },
  { id: "choice", label: "Choice", hint: "Pick one or switch it on: tabs, filters and colors.", lookLabel: "The picked one" },
  { id: "menu", label: "Menu", hint: "Takes you somewhere: the whole top bar, menus, side menus and back links.", lookLabel: "Where you are" },
];

export const looksOf = (type: ButtonType) =>
  LOOKS[type].map((id) => ({ id, label: type === "menu" && id === "fill" ? "Highlight" : LOOK_LABELS[id] }));

export const HOVERS: { id: HoverEffect; label: string }[] = [
  { id: "none", label: "None" },
  { id: "color", label: "Color" },
  { id: "glow", label: "Glow" },
  { id: "lift", label: "Lift" },
];

export const CORNERS: { id: Corners; label: string }[] = [
  { id: "soft", label: "Soft" },
  { id: "round", label: "Round" },
  { id: "square", label: "Square" },
];

/** A ready-made look for the whole site. Panel shadows and lines are in styles.css, by the same id. */
export type SiteStyle = "soft" | "pill" | "sharp" | "glow";

export const SITE_STYLES: { id: SiteStyle; label: string; hint: string; corners: Corners; buttons: ButtonTypes }[] = [
  {
    id: "soft",
    label: "Soft",
    hint: "Gentle corners and shadows, outlined buttons.",
    corners: "soft",
    buttons: buttonSet("solid glow", "outline color", "bare color", "fill color", "fill color"),
  },
  {
    id: "pill",
    label: "Round",
    hint: "Very round everywhere, buttons filled with a tint that rise under the mouse.",
    corners: "round",
    buttons: buttonSet("solid lift", "tint lift", "tint lift", "fill color", "fill color"),
  },
  {
    id: "sharp",
    label: "Crisp",
    hint: "Square corners and clear lines, no soft shadows.",
    corners: "square",
    buttons: buttonSet("solid color", "outline color", "outline color", "line color", "line color"),
  },
  {
    id: "glow",
    label: "Glow",
    hint: "Panels and main buttons light up in the theme’s color.",
    corners: "soft",
    buttons: buttonSet("glow glow", "outline glow", "bare glow", "outline color", "bold color"),
  },
];

function buttonSet(...parts: string[]): ButtonTypes {
  return Object.fromEntries(
    (Object.keys(LOOKS) as ButtonType[]).map((type, index) => {
      const [look, hover] = parts[index].split(" ");
      return [type, { look, hover }];
    })
  ) as ButtonTypes;
}

export const styleById = (id: SiteStyle) => SITE_STYLES.find((item) => item.id === id) ?? SITE_STYLES[0];

const oneOf = <T extends string>(list: readonly { id: T }[], value: unknown) => list.find((item) => item.id === value)?.id;

export const readSiteStyle = (value: unknown) => oneOf(SITE_STYLES, value);
export const readCorners = (value: unknown) => oneOf(CORNERS, value);

export function readButtonTypes(value: unknown): ButtonTypes | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<Record<ButtonType, { look?: unknown; hover?: unknown }>>;
  const base = SITE_STYLES[0].buttons;
  return Object.fromEntries(
    (Object.keys(LOOKS) as ButtonType[]).map((type) => [
      type,
      {
        look: (LOOKS[type] as readonly string[]).find((look) => look === raw[type]?.look) ?? base[type].look,
        hover: oneOf(HOVERS, raw[type]?.hover) ?? base[type].hover,
      },
    ])
  ) as ButtonTypes;
}

type OldState = { shape?: string; fill?: string; effect?: string; alive?: string };
type OldLook = { rest?: OldState; hover?: OldState; form?: string; tempo?: string };

/** The closest match for buttons made in the editor there was until December 2026, which set each state by hand. */
export function fromOldButtons(value: unknown): { corners: Corners; buttons: ButtonTypes } {
  const raw = (value && typeof value === "object" ? value : {}) as { primary?: OldLook; support?: OldLook } & OldLook;
  const main: OldLook = raw.primary ?? raw;
  const shape = main.rest?.shape ?? main.form;
  const effect = (look: OldLook | undefined, fallback: HoverEffect): HoverEffect => {
    const name = look?.hover?.effect;
    return name === "glow" ? "glow" : name === "raised" ? "lift" : name === "fade" ? "color" : fallback;
  };
  const tinted = !!raw.support?.rest?.fill && raw.support.rest.fill !== "none";
  const base = SITE_STYLES[0].buttons;
  return {
    corners: shape === "pill" ? "round" : shape === "sharp" ? "square" : "soft",
    buttons: {
      ...base,
      main: {
        look: main.rest?.alive === "drift" || main.tempo === "drift" ? "moving" : main.rest?.effect === "glow" ? "glow" : "solid",
        hover: effect(main, "color"),
      },
      action: { look: tinted ? "tint" : "outline", hover: effect(raw.support, "color") },
      icon: { look: tinted ? "tint" : "bare", hover: "color" },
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

/** Every color a button can take, worked out so that its label can be read. */
export function buttonColors({ colors, slots, themed, bg, surface, text }: Paint): Record<string, string> {
  const pick = (choice: SlotChoice, fallback: string) =>
    typeof choice === "number" ? colors[Math.min(choice, colors.length - 1)] ?? fallback : fallback;
  const fill = themed ? pick(slots[1], colors[0]) : text;
  const hover = themed ? pick(slots[2], colors[1] ?? fill) : mix(text, bg, 0.3);
  const bar = themed ? pick(slots[0], colors[0]) : text;
  const ink = inkOn(fill, text);
  const fillHover = contrast(hover, fill) >= 1.25 ? hover : mix(fill, ink, 0.2);
  /** As much of a color as the text on it can take. */
  const wash = (color: string, most: number) => {
    let amount = most;
    while (amount > 0.06 && contrast(text, mix(surface, color, amount)) < 5) amount -= 0.02;
    return mix(surface, color, amount);
  };
  return {
    "--btn-fill": fill,
    "--btn-ink": ink,
    "--btn-fill-hover": fillHover,
    "--btn-ink-hover": inkOn(fillHover, text),
    // The outline of a main button. Clear, unless its color would melt into the page.
    "--fill-edge": contrast(fill, bg) >= 3 ? "transparent" : standOut(fill, text, [bg], 3),
    "--btn-line-hover": standOut(hover, text, [bg, surface], 3),
    "--btn-tint": wash(fill, 0.26),
    "--btn-tint-hover": wash(hover, 0.44),
    "--btn-wash": wash(hover, 0.2),
    "--btn-shine": standOut(fill, text, [bg], 2),
    "--nav-bg": wash(bar, 0.16),
    "--nav-ink": text,
  };
}

export function applyButtons(buttons: ButtonTypes, corners: Corners, paint: Paint) {
  const root = document.documentElement;
  for (const { id } of BUTTON_TYPES) {
    const name = `${id[0].toUpperCase()}${id.slice(1)}`;
    root.dataset[`look${name}`] = buttons[id].look;
    root.dataset[`hover${name}`] = buttons[id].hover;
  }
  root.dataset.corners = corners;
  for (const [name, value] of Object.entries(buttonColors(paint))) root.style.setProperty(name, value);
}
