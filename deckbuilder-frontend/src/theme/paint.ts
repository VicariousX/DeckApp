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

export const BLOOM_AIMS = ["NW", "N", "NE", "E", "SE", "S", "SW", "W"] as const;
export const BLOOM_REACH = ["Near", "Short", "Mid", "Long", "Far"] as const;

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

function slotCost(paint: ColorPaint) {
  return styleMeta(paint.style).slots ? paint.weight : 0;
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
      aim: paint.aim !== undefined && paint.aim >= 0 && paint.aim < BLOOM_AIMS.length ? Math.round(paint.aim) : undefined,
      reach: paint.reach !== undefined && paint.reach >= 0 && paint.reach < BLOOM_REACH.length ? Math.round(paint.reach) : undefined,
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

  let sum = rows.reduce((total, row) => total + slotCost(row), 0);
  for (let index = rows.length - 1; index >= 0 && sum > MAX_LAYERS; index -= 1) {
    if (!styleMeta(rows[index].style).slots) continue;
    const spare = rows[index].weight - 1;
    const cut = Math.min(spare, sum - MAX_LAYERS);
    rows[index].weight -= cut;
    sum -= cut;
  }
  return rows;
}

export function sameWeight(paints: ColorPaint[], weight: number): ColorPaint[] {
  const request = Math.min(MAX_LAYERS, Math.max(1, Math.round(weight)));
  if (!paints.some((paint) => styleMeta(paint.style).slots)) {
    return paints.map((paint) => ({ ...paint, weight: request }));
  }
  const count = paints.length;
  if (!count) return paints;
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
  const request = Math.min(MAX_LAYERS, Math.max(1, Math.round(weight)));
  if (!styleMeta(next[index].style).slots) {
    next[index].weight = request;
    return next;
  }
  const others = next.reduce((total, paint, item) => total + (item === index ? 0 : slotCost(paint)), 0);
  const room = Math.max(1, MAX_LAYERS - others);
  next[index].weight = Math.min(room, request);
  return next;
}

function ink(color: string, amount: number) {
  return `color-mix(in srgb, ${color} ${Math.round(amount * 100)}%, transparent)`;
}

function amountOf(paint: ColorPaint, strength: number) {
  return (OPACITY_STOPS[paint.opacity]?.amount ?? 0.66) * strength;
}

function depth(paints: ColorPaint[], paint: ColorPaint) {
  return paints.length - paints.indexOf(paint);
}

type Part = { color: string; amount: number; weight: number; z: number };

function partsOf(paints: ColorPaint[], style: PaintStyle, strength: number): Part[] {
  return paints
    .filter((paint) => paint.style === style)
    .map((paint) => ({
      color: paint.color,
      amount: amountOf(paint, strength),
      weight: paint.weight,
      z: depth(paints, paint),
    }));
}

function sequence(parts: Part[]) {
  const row: Part[] = [];
  parts.forEach((part) => {
    for (let copy = 0; copy < part.weight; copy += 1) row.push(part);
  });
  return row;
}

function frontZ(parts: Part[]) {
  return parts.reduce((z, part) => Math.max(z, part.z), 0);
}

function bands(parts: Part[]): Artwork {
  const row = sequence(parts);
  const height = 11;
  let at = 0;
  const stops = row.map((part) => {
    const stop = `${ink(part.color, part.amount)} ${at}vh ${at + height}vh`;
    at += height;
    return stop;
  });
  return {
    key: "bands",
    kind: "field",
    z: frontZ(parts),
    image: `repeating-linear-gradient(to bottom, ${stops.join(", ")})`,
  };
}

function stripes(parts: Part[]): Artwork {
  const row = sequence(parts);
  const width = 36;
  let at = 0;
  const stops = row.map((part) => {
    const stop = `${ink(part.color, part.amount)} ${at}px ${at + width}px`;
    at += width;
    return stop;
  });
  return {
    key: "stripes",
    kind: "field",
    z: frontZ(parts),
    image: `repeating-linear-gradient(90deg, ${stops.join(", ")})`,
  };
}

/** Weight 1 is a long blend. Weight 5 is a short one. There is always a blend. */
function edgeGradient(parts: Part[], direction: "to top" | "to bottom") {
  const bands = parts.map((part) => ({
    part,
    body: 8,
    feather: Math.max(1.5, 9.5 - (part.weight - 1) * 2),
  }));
  const total = bands.reduce((sum, band) => sum + band.body + band.feather, 0);
  const scale = total > 44 ? 44 / total : 1;
  let at = 0;
  const stops: string[] = [];
  bands.forEach((band, index) => {
    const color = ink(band.part.color, band.part.amount);
    const body = band.body * scale;
    const feather = band.feather * scale;
    const hold = at + body;
    stops.push(`${color} ${at.toFixed(2)}% ${hold.toFixed(2)}%`);
    at = hold;
    if (index === bands.length - 1) {
      stops.push(`transparent ${(at + feather).toFixed(2)}%`);
    } else {
      const next = bands[index + 1].part;
      stops.push(`${ink(next.color, next.amount)} ${(at + feather).toFixed(2)}%`);
      at += feather;
    }
  });
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}

function horizon(parts: Part[]): Artwork {
  return {
    key: "horizon",
    kind: "field",
    z: frontZ(parts),
    image: edgeGradient(parts, "to top"),
  };
}

function sky(parts: Part[]): Artwork {
  return {
    key: "sky",
    kind: "field",
    z: frontZ(parts),
    image: edgeGradient(parts, "to bottom"),
  };
}

function tide(parts: Part[]): Artwork {
  const image = parts
    .map((part, index) => {
      const rise = 18 + index * 8 + part.weight * 2;
      return `radial-gradient(ellipse 160% ${rise}% at 50% 122%, ${ink(part.color, part.amount)} 0 54%, transparent 68%)`;
    })
    .join(", ");
  return { key: "tide", kind: "field", z: frontZ(parts), image };
}

function rings(parts: Part[]): Artwork {
  let radius = 7;
  const stops = [`transparent 0 ${radius}%`];
  parts.forEach((part) => {
    const thick = 1.8 + part.weight * 1.4;
    const next = radius + thick;
    stops.push(`${ink(part.color, part.amount)} ${radius.toFixed(2)}% ${next.toFixed(2)}%`);
    radius = next + 2.4;
    stops.push(`transparent ${next.toFixed(2)}% ${radius.toFixed(2)}%`);
  });
  return {
    key: "rings",
    kind: "field",
    z: frontZ(parts),
    image: `radial-gradient(circle at 50% 50%, ${stops.join(", ")})`,
  };
}

function shards(parts: Part[]): Artwork {
  const row = sequence(parts);
  const slice = 100 / row.length;
  const gap = slice * 0.22;
  let at = 0;
  const stops = row.flatMap((part) => {
    const color = ink(part.color, part.amount);
    const bit = [
      `${color} ${at.toFixed(2)}% ${(at + slice - gap).toFixed(2)}%`,
      `transparent ${(at + slice - gap).toFixed(2)}% ${(at + slice).toFixed(2)}%`,
    ];
    at += slice;
    return bit;
  });
  return {
    key: "shards",
    kind: "field",
    z: frontZ(parts),
    image: `conic-gradient(from -90deg at 50% 50%, ${stops.join(", ")})`,
    mask: "radial-gradient(circle at 50% 50%, #000 0 30vmin, transparent 32vmin)",
  };
}

function lattice(parts: Part[]): Artwork {
  const across = sequence(parts);
  const down = parts.length > 1 ? sequence([...parts.slice(1), parts[0]]) : across;
  const axis = (row: Part[], direction: string) => {
    const step = 44;
    const stroke = 3;
    let at = 0;
    const stops = row.flatMap((part) => {
      const bit = [
        `transparent ${at}px ${at + step - stroke}px`,
        `${ink(part.color, part.amount)} ${at + step - stroke}px ${at + step}px`,
      ];
      at += step;
      return bit;
    });
    return `repeating-linear-gradient(${direction}, ${stops.join(", ")})`;
  };
  return {
    key: "lattice",
    kind: "field",
    z: frontZ(parts),
    image: `${axis(across, "to right")}, ${axis(down, "to bottom")}`,
  };
}

const SPLOTCH_SPOTS = [
  [18, 30, 28],
  [76, 22, 20],
  [44, 50, 24],
  [84, 64, 18],
  [24, 76, 22],
];

const WASH_SPOTS = [
  [34, 20, 48],
  [72, 42, 42],
  [16, 54, 50],
  [52, 72, 44],
  [82, 80, 36],
];

const BUBBLE_SPOTS = [
  [14, 18, 13],
  [42, 14, 10],
  [70, 26, 15],
  [88, 48, 11],
  [28, 62, 12],
];

const AIM_ANGLE = [-120, -75, -30, 15, 60, 105, 150, 195];
const REACH_SIZE = [64, 76, 88, 100, 112];
const REACH_SPAN = [70, 88, 104, 122, 140];

function bloom(paints: ColorPaint[], strength: number): Artwork[] {
  const marks: Artwork[] = [];
  paints.forEach((paint) => {
    if (paint.style !== "bloom") return;
    const z = depth(paints, paint);
    const aim = AIM_ANGLE[paint.aim ?? paints.indexOf(paint) % AIM_ANGLE.length] ?? AIM_ANGLE[0];
    const reach = paint.reach ?? 2;
    const size = REACH_SIZE[reach] ?? REACH_SIZE[2];
    const span = REACH_SPAN[reach] ?? REACH_SPAN[2];
    for (let copy = 0; copy < paint.weight; copy += 1) {
      const spread = (copy - (paint.weight - 1) / 2) * 14;
      marks.push({
        key: `bloom-${paint.color}-${copy}`,
        kind: "mark",
        style: "bloom",
        z,
        color: paint.color,
        opacity: amountOf(paint, strength),
        angle: aim + spread,
        span,
        size: Math.min(120, size + copy * 6),
      });
    }
  });
  return marks;
}

function scatter(
  paints: ColorPaint[],
  style: "splotch" | "watercolor" | "bubbles",
  spots: number[][],
  strength: number,
): Artwork[] {
  const marks: Artwork[] = [];
  let slot = 0;
  paints.forEach((paint) => {
    if (paint.style !== style) return;
    const z = depth(paints, paint);
    for (let copy = 0; copy < paint.weight && slot < spots.length; copy += 1) {
      const [x, y, size] = spots[slot];
      slot += 1;
      marks.push({
        key: `${style}-${slot}`,
        kind: "mark",
        style,
        z,
        color: paint.color,
        opacity: amountOf(paint, strength),
        x,
        y,
        size,
      });
    }
  });
  return marks;
}

export function composeArtwork(paints: ColorPaint[], strength: number): Artwork[] {
  const artwork: Artwork[] = [
    ...scatter(paints, "splotch", SPLOTCH_SPOTS, strength),
    ...scatter(paints, "watercolor", WASH_SPOTS, strength),
    ...scatter(paints, "bubbles", BUBBLE_SPOTS, strength),
    ...bloom(paints, strength),
  ];
  const fields: [PaintStyle, (parts: Part[]) => Artwork][] = [
    ["bands", bands],
    ["stripes", stripes],
    ["horizon", horizon],
    ["sky", sky],
    ["tide", tide],
    ["rings", rings],
    ["shards", shards],
    ["lattice", lattice],
  ];
  fields.forEach(([style, build]) => {
    const parts = partsOf(paints, style, strength);
    if (parts.length) artwork.push(build(parts));
  });
  return artwork.sort((a, b) => a.z - b.z);
}
