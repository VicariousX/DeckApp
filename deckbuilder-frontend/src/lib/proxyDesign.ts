import { averageColor, normalizeElement, type OverlayElement, type OverlayTemplate, type ProxyFields } from "./overlayTemplates";
import type { ProxyDesign } from "./proxyRender";
import { isBackingStyle, ROOM, type BackingStyle } from "./textBacking";

/** One side of a proxy while it is being made. */
export type SideDraft = {
  art: HTMLImageElement | null;
  /** The chosen file, until it is uploaded. */
  file: Blob | null;
  /** Where the art is stored, once it is. */
  artUrl: string;
  finished: boolean;
  templateId: string;
  fields: ProxyFields;
  hideReminders: boolean;
  offset: { x: number; y: number };
  scale: number;
  artColor: string;
};

export function emptyDraft(fields: ProxyFields, templateId: string): SideDraft {
  return {
    art: null,
    file: null,
    artUrl: "",
    finished: false,
    templateId,
    fields,
    hideReminders: false,
    offset: { x: 0, y: 0 },
    scale: 1,
    artColor: "#5a5a5a",
  };
}

export function withArt(draft: SideDraft, art: HTMLImageElement, source: { file?: Blob; url?: string }): SideDraft {
  return {
    ...draft,
    art,
    file: source.file ?? null,
    artUrl: source.url ?? "",
    offset: { x: 0, y: 0 },
    scale: 1,
    artColor: averageColor(art),
  };
}

/** Reminder text is a whole sentence in parentheses. */
export function withoutReminders(rules: string): string {
  return rules
    .replace(/[ \t]*\([^()]*\.\)/g, "")
    .split("\n")
    .filter((line, i, all) => line.trim() || (i > 0 && all[i - 1].trim()))
    .join("\n")
    .trim();
}

const NO_TEMPLATE: OverlayTemplate = { id: "", name: "", elements: [], updatedAt: "" };

export function toDesign(draft: SideDraft, template: OverlayTemplate | undefined): ProxyDesign {
  return {
    template: draft.finished || !template ? NO_TEMPLATE : template,
    fields: draft.hideReminders ? { ...draft.fields, rules: withoutReminders(draft.fields.rules) } : draft.fields,
    art: draft.art,
    offset: draft.offset,
    scale: draft.scale,
    artColor: draft.artColor,
  };
}

export type Backing = "none" | "panel" | OverlayElement["highlightStyle"];

export function backingOf(el: OverlayElement): Backing {
  if (el.highlightColor || el.highlightColorSource !== "custom") return el.highlightStyle;
  const hasFill = el.backgroundSource !== "custom" || (el.background !== "" && el.background !== "transparent");
  return hasFill && el.backgroundOpacity > 0 ? "panel" : "none";
}

/** Swaps what sits behind a part, keeping its color and strength where it has them. */
export function withBacking(el: OverlayElement, kind: "none" | "panel" | BackingStyle): OverlayElement {
  const before = backingOf(el);
  const bare = { ...el, highlightColor: "", highlightColorSource: "custom" as const, backgroundOpacity: 0 };
  if (kind === "none") return bare;
  const color = before === "panel" ? el.background : before === "none" ? "#000000" : el.highlightColor || "#000000";
  const source = before === "panel" ? el.backgroundSource : before === "none" ? "custom" : el.highlightColorSource;
  if (kind === "panel") {
    return normalizeElement({ ...bare, background: color, backgroundSource: source, backgroundOpacity: 0.65, cornerRadius: el.cornerRadius || 8, padding: Math.max(el.padding, 10) });
  }
  const [spread, spreadY] = ROOM[kind];
  return {
    ...bare,
    highlightColor: color,
    highlightColorSource: source,
    highlightStyle: kind,
    highlightOpacity: before === "none" ? 0.85 : before === "panel" ? el.backgroundOpacity : el.highlightOpacity,
    // Each style is drawn to fit its words, so tuning made for another one does not carry over.
    highlightSpread: spread,
    highlightSpreadY: spreadY,
    highlightOffsetX: 0,
    highlightOffsetY: 0,
    highlightScaleX: 1,
    highlightScaleY: 1,
    highlightMode: kind !== "glow" && (el.type === "rules" || el.type === "flavor") ? "block" : "line",
  };
}

const HAS_WORDS = (el: OverlayElement) => !["mana", "panel", "frameImage"].includes(el.type);

/** Gives every part with words the same backing and color as this one. Places, sizes and text stay. */
export function backingForAll(elements: OverlayElement[], from: OverlayElement): OverlayElement[] {
  const kind = backingOf(from);
  return elements.map((el) => {
    if (el.id === from.id || !HAS_WORDS(el)) return el;
    if (kind === "none") return withBacking(el, "none");
    if (kind === "panel") {
      const { background, backgroundSource, backgroundOpacity, cornerRadius, borderWidth, borderColor, borderSource, borderOpacity } = from;
      return { ...withBacking(el, "panel"), background, backgroundSource, backgroundOpacity, cornerRadius, borderWidth, borderColor, borderSource, borderOpacity };
    }
    const { highlightColor, highlightColorSource, highlightOpacity, highlightSpread, highlightSpreadY } = from;
    const same = { highlightColor, highlightColorSource, highlightOpacity };
    // Styles from older templates are tuned part by part, so only their look is shared.
    if (!isBackingStyle(kind)) return { ...withBacking(el, "none"), ...same, highlightStyle: kind };
    return { ...withBacking(el, kind), ...same, highlightSpread, highlightSpreadY };
  });
}

/** Gives every part with words the same text color, outline and shadow as this one. */
export function textColorForAll(elements: OverlayElement[], from: OverlayElement): OverlayElement[] {
  const { color, colorSource, textOutline, textOutlineWidth, textShadow } = from;
  return elements.map((el) => (HAS_WORDS(el) ? { ...el, color, colorSource, textOutline, textOutlineWidth, textShadow } : el));
}
