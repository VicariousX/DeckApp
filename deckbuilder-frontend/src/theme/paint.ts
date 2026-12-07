export type PaintStyle =
  | "splotch"
  | "watercolor"
  | "bands"
  | "stripes"
  | "bubbles"
  | "rings"
  | "horizon"
  | "lattice"
  | "tide"
  | "shards";

export type OpacityStop = 0 | 1 | 2 | 3 | 4;

export type ColorPaint = {
  color: string;
  style: PaintStyle;
  weight: number;
  opacity: OpacityStop;
};

export type PaintLayer = {
  key: string;
  color: string;
  style: PaintStyle;
  opacity: number;
  x: number;
  y: number;
  angle: number;
  phase: number;
  size: number;
  z: number;
};

export const MAX_LAYERS = 5;

/** Separated homes. The center is smaller so it sits in the gap. */
export const PLACEMENTS = [
  { x: 22, y: 26, size: 46, angle: 112, phase: 10 },
  { x: 78, y: 24, size: 42, angle: 22, phase: 42 },
  { x: 20, y: 74, size: 44, angle: 158, phase: 74 },
  { x: 80, y: 76, size: 40, angle: 68, phase: 26 },
  { x: 50, y: 48, size: 32, angle: 90, phase: 54 },
];

export const PAINT_STYLES: { id: PaintStyle; label: string; starter: boolean }[] = [
  { id: "splotch", label: "Splotch", starter: true },
  { id: "bands", label: "Bands", starter: true },
  { id: "stripes", label: "Stripes", starter: true },
  { id: "bubbles", label: "Bubbles", starter: true },
  { id: "rings", label: "Rings", starter: true },
  { id: "horizon", label: "Horizon", starter: false },
  { id: "watercolor", label: "Watercolor", starter: false },
  { id: "lattice", label: "Lattice", starter: false },
  { id: "tide", label: "Tide", starter: false },
  { id: "shards", label: "Shards", starter: false },
];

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

  let sum = rows.reduce((total, row) => total + row.weight, 0);
  for (let index = rows.length - 1; index >= 0 && sum > MAX_LAYERS; index -= 1) {
    const spare = rows[index].weight - 1;
    const cut = Math.min(spare, sum - MAX_LAYERS);
    rows[index].weight -= cut;
    sum -= cut;
  }
  return rows;
}

export function sameWeight(paints: ColorPaint[], weight: number): ColorPaint[] {
  const count = paints.length;
  if (!count) return paints;
  const request = Math.min(MAX_LAYERS, Math.max(1, Math.round(weight)));
  if (count * request <= MAX_LAYERS) {
    return paints.map((paint) => ({ ...paint, weight: request }));
  }
  const base = Math.max(1, Math.floor(MAX_LAYERS / count));
  let extra = MAX_LAYERS - base * count;
  return paints.map((paint) => {
    const bonus = extra > 0 ? 1 : 0;
    extra -= bonus;
    return { ...paint, weight: Math.min(request, base + bonus) };
  });
}

export function withWeight(paints: ColorPaint[], index: number, weight: number): ColorPaint[] {
  const next = paints.map((paint) => ({ ...paint }));
  const others = next.reduce((total, paint, item) => total + (item === index ? 0 : paint.weight), 0);
  const room = Math.max(1, MAX_LAYERS - others);
  next[index].weight = Math.min(room, Math.max(1, Math.round(weight)));
  return next;
}

export function expandPaints(paints: ColorPaint[], strength: number): PaintLayer[] {
  const layers: PaintLayer[] = [];
  paints.forEach((paint, colorIndex) => {
    const amount = (OPACITY_STOPS[paint.opacity]?.amount ?? 0.76) * strength;
    for (let copy = 0; copy < paint.weight; copy += 1) {
      if (layers.length >= MAX_LAYERS) return;
      const place = PLACEMENTS[layers.length];
      layers.push({
        key: `${colorIndex}-${copy}-${paint.color}`,
        color: paint.color,
        style: paint.style,
        opacity: amount,
        x: place.x,
        y: place.y,
        angle: place.angle,
        phase: place.phase,
        size: place.size,
        z: MAX_LAYERS - layers.length,
      });
    }
  });
  return layers;
}
