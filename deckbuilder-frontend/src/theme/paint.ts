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
  opacity: OpacityStop;
  aim?: number;
  reach?: number;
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
  style?: "splotch" | "watercolor" | "bubbles" | "bloom";
  z: number;
  color?: string;
  opacity?: number;
  x?: number;
  y?: number;
  size?: number;
  angle?: number;
  span?: number;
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

export function reconcile(
  colors: string[],
  stored: ColorPaint[] | undefined,
  unlocked: PaintStyle[],
): ColorPaint[] {
  const canonical = new Map(colors.map((color) => [color.toLowerCase(), color]));
  const starters = starterStyles();
  const used = new Set<string>();
  const rows: ColorPaint[] = [];

  for (const paint of stored ?? []) {
    const key = paint.color.toLowerCase();
    const color = canonical.get(key);
    if (!color || used.has(key)) continue;
    used.add(key);
    rows.push({
      color,
      style: unlocked.includes(paint.style) ? paint.style : starters[rows.length % starters.length],
      weight: Math.min(MAX_LAYERS, Math.max(1, Math.round(paint.weight) || 1)),
      opacity: paint.opacity >= 0 && paint.opacity <= 4 ? paint.opacity : 2,
      aim: paint.aim !== undefined && paint.aim >= 0 && paint.aim < COMPASS.length ? Math.round(paint.aim) : undefined,
      reach: paint.reach !== undefined && paint.reach >= 0 && paint.reach < DISTANCE_STOPS.length ? Math.round(paint.reach) : undefined,
    });
  }

  colors.forEach((color) => {
    if (used.has(color.toLowerCase())) return;
    rows.push({
      color,
      style: starters[rows.length % starters.length],
      weight: 1,
      opacity: 2,
    });
  });

  return rows;
}

export function sameWeight(paints: ColorPaint[], weight: number): ColorPaint[] {
  const request = Math.min(SCALE_STOPS.length, Math.max(1, Math.round(weight)));
  return paints.map((paint) => ({ ...paint, weight: request }));
}

export function withWeight(paints: ColorPaint[], index: number, weight: number): ColorPaint[] {
  const next = paints.map((paint) => ({ ...paint }));
  next[index].weight = Math.min(SCALE_STOPS.length, Math.max(1, Math.round(weight)));
  return next;
}

function ink(color: string, amount: number) {
  return `color-mix(in srgb, ${color} ${Math.round(amount * 100)}%, transparent)`;
}

function amountOf(paint: ColorPaint, strength: number) {
  return (OPACITY_STOPS[paint.opacity]?.amount ?? 0.66) * strength;
}

const COMPASS_DEG = [-90, -45, 0, 45, 90, 135, 180, -135];
const DISTANCE = [0, 14, 28, 42, 54];
const THICKNESS = [8, 14, 22, 32, 44];

function featherOf(paint: ColorPaint) {
  return [26, 16, 9, 4, 1.5][paint.opacity] ?? 9;
}

function thickOf(paint: ColorPaint) {
  return THICKNESS[Math.min(THICKNESS.length - 1, Math.max(0, (paint.weight || 1) - 1))];
}

function placed(paint: ColorPaint, index: number) {
  const aim = paint.aim ?? index % COMPASS.length;
  const dist = DISTANCE[paint.reach ?? Math.min(4, 1 + (index % 3))] ?? DISTANCE[2];
  const deg = COMPASS_DEG[aim] ?? -90;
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
    const thick = thickOf(paint);
    const fade = featherOf(paint);
    const z = paints.length - index;
    const key = `${paint.style}-${index}-${paint.color}`;
    if (paint.style === "horizon" || paint.style === "sky" || paint.style === "tide") {
      const anchor = paint.style === "sky" ? -8 : paint.style === "tide" ? 112 : 104;
      const rise = Math.max(thick + 10, Math.abs(spot.y - anchor));
      const width = paint.style === "tide" ? 80 + thick : 46 + thick;
      return {
        key,
        kind: "field" as const,
        z,
        image: `radial-gradient(ellipse ${width}% ${rise}% at ${spot.x}% ${anchor}%, ${tone} 0 ${thick}%, transparent ${thick + fade}%)`,
      };
    }
    if (paint.style === "bands") {
      const from = Math.max(0, spot.y - thick / 2);
      return {
        key,
        kind: "field" as const,
        z,
        image: `linear-gradient(to bottom, transparent ${from}%, ${tone} ${from}% ${from + thick}%, transparent ${from + thick + fade}%)`,
      };
    }
    if (paint.style === "stripes") {
      const from = Math.max(0, spot.x - thick / 2);
      return {
        key,
        kind: "field" as const,
        z,
        image: `linear-gradient(to right, transparent ${from}%, ${tone} ${from}% ${from + thick}%, transparent ${from + thick + fade}%)`,
      };
    }
    if (paint.style === "lattice") {
      const y = Math.max(0, spot.y - thick / 4);
      const x = Math.max(0, spot.x - thick / 4);
      const bar = Math.max(2, thick / 3);
      return {
        key,
        kind: "field" as const,
        z,
        image: [
          `linear-gradient(to bottom, transparent ${y}%, ${tone} ${y}% ${y + bar}%, transparent ${y + bar + fade}%)`,
          `linear-gradient(to right, transparent ${x}%, ${tone} ${x}% ${x + bar}%, transparent ${x + bar + fade}%)`,
        ].join(", "),
      };
    }
    if (paint.style === "rings" || paint.style === "bloom") {
      const radius = Math.max(12, spot.dist + 10);
      const stroke = Math.max(1.5, thick / (paint.style === "bloom" ? 4 : 3));
      const inner = Math.max(0, radius - stroke);
      const outer = radius + stroke;
      const arc = paint.style === "bloom" ? thick * 2.2 + 36 : 360;
      const css = spot.deg + 90 - arc / 2;
      return {
        key,
        kind: "field" as const,
        z,
        image: `radial-gradient(circle at 50% 50%, transparent 0 ${inner}%, ${tone} ${inner}% ${outer}%, transparent ${outer + fade * 0.35}%)`,
        mask:
          paint.style === "bloom"
            ? `conic-gradient(from ${css}deg, transparent 0deg, #000 ${Math.max(6, fade)}deg, #000 ${arc}deg, transparent ${arc + Math.max(6, fade)}deg, transparent 360deg)`
            : undefined,
      };
    }
    if (paint.style === "shards") {
      const arc = 16 + thick;
      const css = spot.deg + 90 - arc / 2;
      const reach = Math.max(18, spot.dist + 16);
      return {
        key,
        kind: "field" as const,
        z,
        image: `conic-gradient(from ${css}deg, transparent 0deg, ${tone} ${Math.max(4, fade / 2)}deg, ${tone} ${arc}deg, transparent ${arc + Math.max(4, fade / 2)}deg, transparent 360deg)`,
        mask: `radial-gradient(circle at 50% 50%, #000 0 ${reach}%, transparent ${reach + fade}%)`,
      };
    }
    const core = paint.style === "bubbles" ? thick * 0.55 : paint.style === "watercolor" ? thick * 0.7 : thick * 0.45;
    const edge = core + (paint.style === "bubbles" ? Math.max(1.5, fade * 0.15) : fade * (paint.style === "watercolor" ? 0.9 : 0.55));
    return {
      key,
      kind: "field" as const,
      z,
      image: `radial-gradient(circle at ${spot.x}% ${spot.y}%, ${tone} 0 ${core}%, transparent ${edge}%)`,
    };
  });
}


