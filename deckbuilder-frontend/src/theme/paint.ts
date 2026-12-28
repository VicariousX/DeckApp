export type PaintStyle =
  | "splotch"
  | "watercolor"
  | "bands"
  | "stripes"
  | "bubbles"
  | "rings"
  | "horizon"
  | "sky"
  | "bloom"
  | "lattice"
  | "tide"
  | "shards";

export type OpacityStop = 0 | 1 | 2 | 3 | 4;

export type ColorPaint = {
  color: string;
  style: PaintStyle;
  weight: number;
  opacity: number;
  length?: number;
  aim?: number;
  reach?: number;
  fine?: boolean;
};

export type StyleGroup = "scatter" | "rhythm" | "ground" | "bloom" | "center";

export type StyleMeta = {
  id: PaintStyle;
  label: string;
  starter: boolean;
  group: StyleGroup;
  order: string;
  step: string;
  steps: readonly string[];
  slots: boolean;
};

const COUNT = ["1", "2", "3", "4", "5"] as const;
const EDGE = ["Soft", "Easy", "Even", "Firm", "Sharp"] as const;
const THICK = ["Thin", "Light", "Even", "Bold", "Heavy"] as const;

export const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export const BLOOM_AIMS = COMPASS;
export const DISTANCE_STOPS = ["Center", "Near", "Mid", "Far", "Edge"] as const;
export const BLOOM_REACH = DISTANCE_STOPS;
export const SCALE_STOPS = ["Hair", "Thin", "Medium", "Thick", "Heavy"] as const;

export const STYLE_GROUPS: { id: StyleGroup; label: string }[] = [
  { id: "scatter", label: "Scatter" },
  { id: "rhythm", label: "Rhythm" },
  { id: "ground", label: "Ground" },
  { id: "bloom", label: "Bloom" },
  { id: "center", label: "Center" },
];

export const PAINT_STYLES: StyleMeta[] = [
  { id: "splotch", label: "Splotch", starter: true, group: "scatter", order: "Front", step: "Marks", steps: COUNT, slots: true },
  { id: "watercolor", label: "Watercolor", starter: false, group: "scatter", order: "Front", step: "Marks", steps: COUNT, slots: true },
  { id: "bubbles", label: "Bubbles", starter: true, group: "scatter", order: "Front", step: "Marks", steps: COUNT, slots: true },
  { id: "bands", label: "Bands", starter: true, group: "rhythm", order: "First", step: "Repeats", steps: COUNT, slots: true },
  { id: "stripes", label: "Stripes", starter: true, group: "rhythm", order: "First", step: "Repeats", steps: COUNT, slots: true },
  { id: "lattice", label: "Lattice", starter: false, group: "rhythm", order: "First", step: "Repeats", steps: COUNT, slots: true },
  { id: "horizon", label: "Horizon", starter: false, group: "ground", order: "Nearest", step: "Edge", steps: EDGE, slots: false },
  { id: "sky", label: "Sky", starter: false, group: "ground", order: "Nearest", step: "Edge", steps: EDGE, slots: false },
  { id: "tide", label: "Tide", starter: false, group: "ground", order: "Nearest", step: "Edge", steps: EDGE, slots: false },
  { id: "bloom", label: "Bloom", starter: false, group: "bloom", order: "Front", step: "Arches", steps: COUNT, slots: true },
  { id: "rings", label: "Rings", starter: true, group: "center", order: "Inner", step: "Thick", steps: THICK, slots: false },
  { id: "shards", label: "Shards", starter: false, group: "center", order: "First", step: "Wedges", steps: COUNT, slots: true },
];

const STYLE_META = new Map(PAINT_STYLES.map((style) => [style.id, style]));

export function styleMeta(id: PaintStyle) {
  return STYLE_META.get(id) ?? PAINT_STYLES[0];
}

export type Artwork = {
  key: string;
  kind: "field" | "mark";
  style?: "splotch" | "watercolor" | "bubbles" | "bloom" | "band" | "stripe" | "cross" | "shard";
  z: number;
  color?: string;
  opacity?: number;
  x?: number;
  y?: number;
  size?: number;
  angle?: number;
  span?: number;
  wide?: number;
  long?: number;
  image?: string;
  mask?: string;
};

export const MAX_LAYERS = 5;

export const OPACITY_STOPS: { id: OpacityStop; label: string; amount: number }[] = [
  { id: 0, label: "Subtle", amount: 0.34 },
  { id: 1, label: "Soft", amount: 0.5 },
  { id: 2, label: "Noticeable", amount: 0.66 },
  { id: 3, label: "Strong", amount: 0.82 },
  { id: 4, label: "Full", amount: 0.96 },
];

const STYLE_SET = new Set(PAINT_STYLES.map((style) => style.id));

export function isPaintStyle(value: string | null | undefined): value is PaintStyle {
  return !!value && STYLE_SET.has(value as PaintStyle);
}

export function starterStyles(): PaintStyle[] {
  return PAINT_STYLES.filter((style) => style.starter).map((style) => style.id);
}

const OLD_AIM = [0, 45, 90, 135, 180, 225, 270, 315];
const OLD_DISTANCE = [0, 25, 50, 75, 100];
const OLD_SCALE = [12, 30, 48, 70, 88];
const OLD_PRESENCE = [8, 28, 50, 74, 96];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function compassLabel(degrees: number) {
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const turn = ((degrees % 360) + 360) % 360;
  return names[Math.round(turn / 45) % 8];
}

function tune(paint: ColorPaint, index: number): ColorPaint {
  if (paint.fine) {
    return {
      ...paint,
      aim: clamp(paint.aim ?? (index * 45) % 360, 0, 359),
      reach: clamp(paint.reach ?? 40, 0, 100),
      weight: clamp(paint.weight, 0, 100),
      length: clamp(paint.length ?? 100, 0, 100),
      opacity: clamp(paint.opacity, 0, 100),
      fine: true,
    };
  }
  const aim = paint.aim !== undefined && paint.aim >= 0 && paint.aim < OLD_AIM.length ? Math.round(paint.aim) : index % OLD_AIM.length;
  const distance = paint.reach !== undefined && paint.reach >= 0 && paint.reach < OLD_DISTANCE.length
    ? Math.round(paint.reach)
    : Math.min(OLD_DISTANCE.length - 1, 1 + (index % 3));
  const scale = clamp(Math.round(paint.weight || 1) - 1, 0, OLD_SCALE.length - 1);
  const presence = paint.opacity >= 0 && paint.opacity <= 4 ? Math.round(paint.opacity) : 2;
  return {
    ...paint,
    aim: OLD_AIM[aim],
    reach: OLD_DISTANCE[distance],
    weight: OLD_SCALE[scale],
    length: 100,
    opacity: OLD_PRESENCE[presence],
    fine: true,
  };
}
/** A color nobody has painted yet: a wide, faint glow near the edge, clear of the cards in the middle. */
function softStart(color: string, index: number, count: number): ColorPaint {
  const aim = Math.round(315 + (index * 360) / count) % 360;
  return { color, style: "splotch", weight: 100, length: 80, opacity: 0, aim, reach: 100, fine: true };
}

export function reconcile(
  colors: string[],
  stored: ColorPaint[] | undefined,
  unlocked: PaintStyle[],
): ColorPaint[] {
  const starters = starterStyles();
  return colors.map((color, index) => {
    const slot = stored?.[index];
    if (!slot) return softStart(color, index, colors.length);
    const style = unlocked.includes(slot.style) ? slot.style : starters[index % starters.length];
    return tune(
      {
        color,
        style,
        weight: slot.weight ?? 1,
        length: slot.length,
        opacity: slot.opacity ?? 2,
        aim: slot.aim,
        reach: slot.reach,
        fine: slot.fine,
      },
      index,
    );
  });
}

export function sameOpacity(paints: ColorPaint[], opacity: number): ColorPaint[] {
  const request = clamp(opacity, 0, 100);
  return paints.map((paint) => ({ ...paint, opacity: request, fine: true }));
}

export function sameWeight(paints: ColorPaint[], weight: number): ColorPaint[] {
  const request = clamp(weight, 0, 100);
  return paints.map((paint) => ({ ...paint, weight: request, fine: true }));
}

export function sameLength(paints: ColorPaint[], length: number): ColorPaint[] {
  const request = clamp(length, 0, 100);
  return paints.map((paint) => ({ ...paint, length: request, fine: true }));
}

export function withWeight(paints: ColorPaint[], index: number, weight: number): ColorPaint[] {
  const next = paints.map((paint) => ({ ...paint }));
  next[index] = { ...next[index], weight: clamp(weight, 0, 100), fine: true };
  return next;
}

function ink(color: string, amount: number) {
  return `color-mix(in oklab, ${color} ${Math.round(amount * 100)}%, transparent)`;
}

function amountOf(paint: ColorPaint, strength: number) {
  const presence = clamp(paint.opacity, 0, 100) / 100;
  return (0.28 + presence * 0.7) * strength;
}

function featherOf(paint: ColorPaint) {
  return 28 - (clamp(paint.opacity, 0, 100) / 100) * 26;
}

function girth(percent: number, max: number) {
  const t = clamp(percent, 0, 100) / 100;
  return 0.08 + t * t * (max - 0.08);
}

function sweep(percent: number, max: number) {
  const t = clamp(percent, 0, 100) / 100;
  return 0.6 + t * t * (max - 0.6);
}

function placed(paint: ColorPaint, index: number) {
  const aim = paint.aim ?? (index * 45) % 360;
  const dist = (clamp(paint.reach ?? 40, 0, 100) / 100) * 56;
  const deg = aim - 90;
  const rad = (deg * Math.PI) / 180;
  return {
    deg,
    dist,
    x: 50 + Math.cos(rad) * dist,
    y: 50 + Math.sin(rad) * dist,
  };
}

export function composeArtwork(paints: ColorPaint[], strength: number): Artwork[] {
  return paints.map((paint, index) => {
    const spot = placed(paint, index);
    const tone = ink(paint.color, amountOf(paint, strength));
    const width = girth(paint.weight, 46);
    const length = girth(paint.length ?? 100, 78);
    const fade = featherOf(paint);
    const z = paints.length - index;
    const key = `${paint.style}-${index}-${paint.color}`;
    const presence = clamp(paint.opacity, 0, 100) / 100;
    const hold = 18 + presence * 52;
    const edge = Math.min(100, hold + (1 - presence) * 46);
    if (paint.style === "horizon" || paint.style === "sky" || paint.style === "tide") {
      const anchor = paint.style === "sky" ? -4 : paint.style === "tide" ? 108 : 102;
      const pull = girth(paint.length ?? 100, 72);
      const breadth = paint.style === "tide" ? girth(paint.weight, 90) : width;
      const solid = Math.min(28, Math.max(pull, breadth) * 0.22);
      return {
        key,
        kind: "field" as const,
        z,
        image: `radial-gradient(ellipse ${breadth}% ${pull}% at ${spot.x}% ${anchor}%, ${tone} 0 ${solid}%, transparent ${solid + fade * 0.45}%)`,
      };
    }
    if (paint.style === "rings" || paint.style === "bloom") {
      const radius = Math.max(girth(paint.reach ?? 40, 48), width + 0.4);
      const stroke = girth(paint.weight, paint.style === "bloom" ? 7 : 10);
      const inner = Math.max(0, radius - stroke);
      const outer = radius + stroke;
      const arc = paint.style === "bloom" ? sweep(paint.length ?? 100, 180) : sweep(paint.length ?? 100, 360);
      const css = spot.deg + 90 - arc / 2;
      const soften = Math.min(fade * 0.35, arc * 0.3);
      return {
        key,
        kind: "field" as const,
        z,
        image: `radial-gradient(circle at 50% 50%, transparent 0 ${inner}%, ${tone} ${inner}% ${outer}%, transparent ${outer + Math.max(0.15, fade * 0.12)}%)`,
        mask:
          arc < 358
            ? `conic-gradient(from ${css}deg, transparent 0deg, #000 ${soften}deg, #000 ${arc}deg, transparent ${arc + soften}deg, transparent 360deg)`
            : undefined,
      };
    }
    const markStyle =
      paint.style === "bands"
        ? "band"
        : paint.style === "stripes"
          ? "stripe"
          : paint.style === "lattice"
            ? "cross"
            : paint.style === "shards"
              ? "shard"
              : paint.style === "watercolor"
                ? "watercolor"
                : paint.style === "bubbles"
                  ? "bubbles"
                  : "splotch";
    const along = paint.style === "stripes" ? girth(paint.length ?? 100, 90) : length;
    const across = paint.style === "stripes" ? width : paint.style === "bands" ? girth(paint.weight, 28) : width;
    return {
      key,
      kind: "mark" as const,
      style: markStyle,
      z,
      color: paint.color,
      opacity: amountOf(paint, strength),
      x: spot.x,
      y: spot.y,
      angle: paint.style === "bands" || paint.style === "stripes" ? 0 : spot.deg,
      long: paint.style === "stripes" ? across : paint.style === "lattice" ? along : along,
      wide: paint.style === "stripes" ? along : paint.style === "lattice" ? along : across,
      span: markStyle === "cross" ? Math.min(100, (girth(paint.weight, 12) / Math.max(along, 0.08)) * 100) : hold,
      size: edge,
    };
  });
}
