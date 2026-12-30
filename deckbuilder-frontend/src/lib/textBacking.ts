/**
 * What sits behind words: every style here is drawn to the size of the words it is for,
 * so it lines up without tuning and is never stretched out of shape.
 */
export type BackingStyle = "stroke" | "ink" | "torn" | "glow" | "band";
export type Rect = { x: number; y: number; w: number; h: number };

export const BACKING_STYLES: readonly BackingStyle[] = ["stroke", "ink", "torn", "glow", "band"];
export const isBackingStyle = (style: string): style is BackingStyle => (BACKING_STYLES as readonly string[]).includes(style);

/** Space left around the words, before the person changes it. */
export const ROOM: Record<BackingStyle, [number, number]> = {
  stroke: [18, 9],
  ink: [20, 9],
  torn: [18, 8],
  glow: [10, 7],
  band: [0, 4],
};

type Rgb = [number, number, number];

function hash(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Smooth noise from 0 to 1. */
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy, seed) * (1 - sx) + hash(ix + 1, iy, seed) * sx;
  const low = hash(ix, iy + 1, seed) * (1 - sx) + hash(ix + 1, iy + 1, seed) * sx;
  return top * (1 - sy) + low * sy;
}

const layered = (x: number, y: number, seed: number) =>
  noise(x, y, seed) * 0.55 + noise(x * 2.1, y * 2.1, seed + 7) * 0.3 + noise(x * 4.3, y * 4.3, seed + 13) * 0.15;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
function smooth(from: number, to: number, v: number): number {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** How far inside the nearest box a point is. Outside is negative. */
function depth(rects: Rect[], x: number, y: number, corner: number): number {
  let best = -Infinity;
  for (const r of rects) {
    const c = Math.min(corner, r.w / 2, r.h / 2);
    const qx = Math.abs(x - r.x - r.w / 2) - r.w / 2 + c;
    const qy = Math.abs(y - r.y - r.h / 2) - r.h / 2 + c;
    const d = c - Math.min(Math.max(qx, qy), 0) - Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    if (d > best) best = d;
  }
  return best;
}

/** Strength and lightening of one point of a style. Lightening shows torn paper's rough core. */
type Shade = (x: number, y: number) => [alpha: number, light: number];

function shadeFor(style: "ink" | "torn" | "glow", rects: Rect[], seed: number): Shade {
  if (style === "glow") {
    return (x, y) => [smooth(-26, 3, depth(rects, x, y, 24)), 0];
  }
  if (style === "ink") {
    return (x, y) => {
      const d = depth(rects, x, y, 22) + 8 + (layered(x / 46, y / 46, seed) - 0.5) * 34 + (noise(x / 7, y / 7, seed + 3) - 0.5) * 4;
      const rim = Math.exp(-Math.max(0, d) / 5) * 0.3;
      const pool = 0.72 + layered(x / 90, y / 60, seed + 21) * 0.32;
      return [smooth(0, 3, d) * clamp(pool + rim), 0];
    };
  }
  return (x, y) => {
    const rough = (layered(x / 30, y / 30, seed) - 0.5) * 11 + (noise(x / 4, y / 4, seed + 5) - 0.5) * 5;
    const d = depth(rects, x, y, 3) + 5 + rough;
    const core = 3 + noise(x / 12, y / 12, seed + 9) * 5;
    const grain = (noise(x / 2, y / 2, seed + 11) - 0.5) * 0.06;
    return [smooth(0, 1.4, d), d < core ? 0.45 : grain];
  };
}

const drawn = new Map<string, HTMLCanvasElement>();

/** Draws a style once and keeps it, so dragging a part does not draw it again. */
function painted(style: "ink" | "torn" | "glow", rects: Rect[], color: Rgb, seed: number): { canvas: HTMLCanvasElement; x: number; y: number } | null {
  const edge = 34;
  const x0 = Math.floor(Math.min(...rects.map((r) => r.x))) - edge;
  const y0 = Math.floor(Math.min(...rects.map((r) => r.y))) - edge;
  const w = Math.ceil(Math.max(...rects.map((r) => r.x + r.w))) + edge - x0;
  const h = Math.ceil(Math.max(...rects.map((r) => r.y + r.h))) + edge - y0;
  if (w > 2400 || h > 2400) return null;
  const local = rects.map((r) => ({ x: Math.round(r.x - x0), y: Math.round(r.y - y0), w: Math.round(r.w), h: Math.round(r.h) }));
  const key = JSON.stringify([style, local, color, seed]);
  const known = drawn.get(key);
  if (known) return { canvas: known, x: x0, y: y0 };
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const shade = shadeFor(style, local, seed);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const [alpha, light] = shade(x, y);
      if (alpha <= 0) continue;
      for (let c = 0; c < 3; c++) image.data[i + c] = color[c] + (255 - color[c]) * light;
      image.data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  if (drawn.size > 60) drawn.delete(drawn.keys().next().value!);
  drawn.set(key, canvas);
  return { canvas, x: x0, y: y0 };
}

/** Real brush strokes, with the part of each that is solid enough to write on. */
const STROKES = [
  { src: "/highlights/stroke-1.png", left: 0.07, right: 0.898, top: 0.129, bottom: 0.903 },
  { src: "/highlights/stroke-2.png", left: 0.016, right: 0.854, top: 0.124, bottom: 0.711 },
  { src: "/highlights/stroke-3.png", left: 0.104, right: 0.784, top: 0.059, bottom: 0.904 },
] as const;
const loaded = new Map<string, Promise<HTMLImageElement | null>>();

function loadStroke(src: string): Promise<HTMLImageElement | null> {
  const known = loaded.get(src);
  if (known) return known;
  const loading = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      loaded.delete(src);
      resolve(null);
    };
    img.src = src;
  });
  loaded.set(src, loading);
  return loading;
}

/** Tall blocks get a stroke for every row, so no stroke is stretched taller than a brush. */
export function strokeRows(rect: Rect, row: number): Rect[] {
  const count = rect.h > row * 1.7 ? Math.max(2, Math.round(rect.h / (row * 1.25))) : 1;
  const step = rect.h / count;
  const lap = count > 1 ? step * 0.22 : 0;
  return Array.from({ length: count }, (_, i) => {
    const y = rect.y + step * i - (i ? lap : 0);
    const nudge = count > 1 ? (hash(i, 3, 5) - 0.5) * 16 : 0;
    return { x: rect.x + nudge, y, w: rect.w, h: step + (i ? lap : 0) + (i < count - 1 ? lap : 0) };
  });
}

/** The ragged ends keep their shape and only the solid middle is stretched. */
async function stroke(ctx: CanvasRenderingContext2D, rect: Rect, seed: number) {
  const part = STROKES[seed % STROKES.length];
  const img = await loadStroke(part.src);
  if (!img) return;
  const { naturalWidth: iw, naturalHeight: ih } = img;
  const h = rect.h / (part.bottom - part.top);
  const y = rect.y - h * part.top;
  const size = h / ih;
  const head = Math.min(part.left * iw * size, 40);
  const tail = Math.min((1 - part.right) * iw * size, 80);
  const l = part.left * iw, r = part.right * iw;
  ctx.drawImage(img, 0, 0, l, ih, rect.x - head, y, head + 0.5, h);
  ctx.drawImage(img, l, 0, r - l, ih, rect.x, y, rect.w, h);
  ctx.drawImage(img, r, 0, iw - r, ih, rect.x + rect.w - 0.5, y, tail, h);
}

/** Joins boxes that are close above each other, so their bands become one instead of stripes. */
export function joined<T extends { y: number; h: number }>(parts: T[], gap: number): T[][] {
  const groups: { bottom: number; parts: T[] }[] = [];
  for (const part of [...parts].sort((a, b) => a.y - b.y)) {
    const last = groups[groups.length - 1];
    if (last && part.y - last.bottom <= gap) {
      last.parts.push(part);
      last.bottom = Math.max(last.bottom, part.y + part.h);
    } else groups.push({ bottom: part.y + part.h, parts: [part] });
  }
  return groups.map((g) => g.parts);
}

/** A band across the whole card that melts into the art, and runs off the card when it is near an edge. */
function band(ctx: CanvasRenderingContext2D, rects: Rect[], color: Rgb, card: { w: number; h: number }) {
  const top = Math.min(...rects.map((r) => r.y));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  const soft = Math.max(36, Math.min(110, (bottom - top) * 0.55));
  const up = top < card.h * 0.12 ? null : top - soft;
  const down = bottom > card.h * 0.84 ? null : bottom + soft;
  const from = up ?? 0, to = down ?? card.h;
  const g = ctx.createLinearGradient(0, from, 0, to);
  const at = (y: number) => clamp((y - from) / (to - from));
  const tint = (a: number) => `rgba(${color.join()},${a})`;
  if (up !== null) for (const s of [0, 0.25, 0.5, 0.75]) g.addColorStop(at(from + soft * s), tint(smooth(0, 1, s)));
  g.addColorStop(at(top), tint(1));
  g.addColorStop(at(bottom), tint(1));
  if (down !== null) for (const s of [0.25, 0.5, 0.75, 1]) g.addColorStop(at(bottom + soft * s), tint(1 - smooth(0, 1, s)));
  ctx.fillStyle = g;
  ctx.fillRect(0, from, card.w, to - from);
}

/** `rects` are the boxes the words need, one for each line or one for all of them. `row` is the height of a line. */
export async function drawBacking(
  ctx: CanvasRenderingContext2D,
  style: BackingStyle,
  rects: Rect[],
  look: { color: Rgb; opacity: number; row: number; seed: number },
  card: { w: number; h: number }
): Promise<void> {
  if (!rects.length) return;
  const { color, seed } = look;
  let picture: { canvas: HTMLCanvasElement; x: number; y: number } | null;
  if (style === "stroke" || style === "band") {
    const canvas = document.createElement("canvas");
    canvas.width = card.w;
    canvas.height = card.h;
    const own = canvas.getContext("2d");
    if (!own) return;
    if (style === "band") band(own, rects, color, card);
    else {
      let n = seed;
      for (const rect of rects) for (const row of strokeRows(rect, look.row)) await stroke(own, row, n++);
      own.globalCompositeOperation = "source-in";
      own.fillStyle = `rgb(${color.join()})`;
      own.fillRect(0, 0, card.w, card.h);
    }
    picture = { canvas, x: 0, y: 0 };
  } else {
    picture = painted(style, rects, color, seed);
  }
  if (!picture) return;
  // Drawn as one picture, so strokes that overlap do not show through each other.
  ctx.save();
  ctx.globalAlpha = clamp(look.opacity);
  if (style === "torn") {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
  }
  ctx.drawImage(picture.canvas, picture.x, picture.y);
  ctx.restore();
}
