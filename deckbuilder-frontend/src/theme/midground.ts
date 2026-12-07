export type MidStyle = "none" | "wash" | "echo" | "grain" | "veil" | "sheen" | "ring";

export type MidStyleMeta = {
  id: MidStyle;
  label: string;
  blurb: string;
  starter: boolean;
};

export const MID_STYLES: MidStyleMeta[] = [
  { id: "none", label: "None", blurb: "Empty layer", starter: true },
  { id: "wash", label: "Wash", blurb: "A pool of the first theme color", starter: true },
  { id: "echo", label: "Echo", blurb: "A second pool of the last theme color", starter: true },
  { id: "grain", label: "Grain", blurb: "Neutral texture", starter: true },
  { id: "veil", label: "Veil", blurb: "A horizontal band of the theme", starter: false },
  { id: "sheen", label: "Sheen", blurb: "A diagonal light across the page", starter: false },
  { id: "ring", label: "Ring", blurb: "A vignette in the darkest theme color", starter: false },
];

export const MID_SLOTS = 5;

export const DEFAULT_MIDS: MidStyle[] = ["wash", "echo", "grain", "none", "none"];

const STYLE_SET = new Set(MID_STYLES.map((style) => style.id));

export function isMidStyle(value: string | null | undefined): value is MidStyle {
  return !!value && STYLE_SET.has(value as MidStyle);
}

export function starterMids(): MidStyle[] {
  return MID_STYLES.filter((style) => style.starter).map((style) => style.id);
}
