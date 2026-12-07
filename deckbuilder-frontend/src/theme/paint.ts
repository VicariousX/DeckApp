export type PaintStyle = "splotch" | "watercolor" | "bands" | "stripes" | "bubbles";

export type OpacityStop = 0 | 1 | 2 | 3;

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
  copy: number;
};

export const MAX_LAYERS = 5;

export const PAINT_STYLES: { id: PaintStyle; label: string; starter: boolean }[] = [
  { id: "splotch", label: "Splotch", starter: true },
  { id: "bands", label: "Bands", starter: true },
  { id: "stripes", label: "Stripes", starter: true },
  { id: "watercolor", label: "Watercolor", starter: false },
  { id: "bubbles", label: "Bubbles", starter: false },
];

export const OPACITY_STOPS: { id: OpacityStop; label: string; amount: number }[] = [
  { id: 0, label: "Subtle", amount: 0.4 },
  { id: 1, label: "Soft", amount: 0.58 },
  { id: 2, label: "Clear", amount: 0.76 },
  { id: 3, label: "Strong", amount: 0.96 },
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
  const known = new Map((stored ?? []).map((paint) => [paint.color.toLowerCase(), paint]));
  const starters = starterStyles();
  const rows = colors.map((color, index) => {
    const existing = known.get(color.toLowerCase());
    const style =
      existing && unlocked.includes(existing.style) ? existing.style : starters[index % starters.length];
    const opacity: OpacityStop =
      existing && existing.opacity >= 0 && existing.opacity <= 3 ? existing.opacity : 2;
    return {
      color,
      style,
      weight: existing ? Math.min(MAX_LAYERS, Math.max(1, Math.round(existing.weight))) : 1,
      opacity,
    };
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
      layers.push({
        key: `${colorIndex}-${copy}-${paint.color}`,
        color: paint.color,
        style: paint.style,
        opacity: amount,
        copy,
      });
    }
  });
  return layers;
}
