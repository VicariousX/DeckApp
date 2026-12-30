import { CARD_H, CARD_W } from "./overlayTemplates";

type Size = { width: number; height: number };
type Placement = { offset: { x: number; y: number }; scale: number };
export type Box = { x: number; y: number; w: number; h: number };

/** Where the art sits on the card, the same way the card is drawn. */
export function artBox(art: Size, { offset, scale }: Placement): Box {
  const ratio = Math.max(CARD_W / art.width, CARD_H / art.height) * scale;
  const w = art.width * ratio;
  const h = art.height * ratio;
  return { x: (CARD_W - w) / 2 + offset.x, y: (CARD_H - h) / 2 + offset.y, w, h };
}

/** True when the art leaves part of the card empty. */
export function hasEmptyEdges(box: Box): boolean {
  return box.x > 1 || box.y > 1 || box.x + box.w < CARD_W - 1 || box.y + box.h < CARD_H - 1;
}

/** Puts the whole picture in the top two thirds, which leaves the rest for words. */
export function roomForWords(art: Size): Placement {
  const whole = artBox(art, { offset: { x: 0, y: 0 }, scale: 1 });
  const scale = (CARD_H * 0.68) / whole.h;
  return { scale, offset: { x: 0, y: -(CARD_H - whole.h * scale) / 2 } };
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not draw the picture.");
  return [canvas, ctx];
}

/** A thin strip, so feet close to the edge are not stretched into the empty part. */
const STRIP = 0.03;
const SOFT = 70;

/**
 * The card with the art where it was put and its edges smeared into the empty part.
 * A plain gap makes the model zoom back in to hide it. A soft blur makes it paint
 * more of the scene there and leave the subject in place.
 */
export function withSmearedEdges(art: HTMLImageElement, box: Box): HTMLCanvasElement {
  const left = Math.max(0, box.x), top = Math.max(0, box.y);
  const right = Math.min(CARD_W, box.x + box.w), bottom = Math.min(CARD_H, box.y + box.h);
  const [canvas, ctx] = canvasOf(CARD_W, CARD_H);
  ctx.drawImage(art, box.x, box.y, box.w, box.h);
  const wide = right - left, thinY = (bottom - top) * STRIP, thinX = wide * STRIP;
  if (top > 0) ctx.drawImage(canvas, left, top, wide, thinY, left, 0, wide, top);
  if (bottom < CARD_H) ctx.drawImage(canvas, left, bottom - thinY, wide, thinY, left, bottom, wide, CARD_H - bottom);
  if (left > 0) ctx.drawImage(canvas, left, 0, thinX, CARD_H, 0, 0, left, CARD_H);
  if (right < CARD_W) ctx.drawImage(canvas, right - thinX, 0, thinX, CARD_H, right, 0, CARD_W - right, CARD_H);

  // Shrinking and growing it again blurs it in every browser. Safari has no canvas blur.
  const [small, smallCtx] = canvasOf(30, 42);
  smallCtx.imageSmoothingQuality = "high";
  smallCtx.drawImage(canvas, 0, 0, 30, 42);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, CARD_W, CARD_H);

  const [sharp, sharpCtx] = canvasOf(CARD_W, CARD_H);
  sharpCtx.drawImage(art, box.x, box.y, box.w, box.h);
  sharpCtx.globalCompositeOperation = "destination-in";
  const fade = (gradient: CanvasGradient, from: number, to: number, size: number) => {
    const soft = Math.min(SOFT, (to - from) / 3) / size;
    const a = Math.max(0, from) / size, b = Math.min(size, to) / size;
    gradient.addColorStop(a, from > 0 ? "transparent" : "#000");
    gradient.addColorStop(a + soft, "#000");
    gradient.addColorStop(b - soft, "#000");
    gradient.addColorStop(b, to < size ? "transparent" : "#000");
    sharpCtx.fillStyle = gradient;
    sharpCtx.fillRect(0, 0, CARD_W, CARD_H);
  };
  fade(sharpCtx.createLinearGradient(0, 0, CARD_W, 0), left, right, CARD_W);
  fade(sharpCtx.createLinearGradient(0, 0, 0, CARD_H), top, bottom, CARD_H);
  ctx.drawImage(sharp, 0, 0);
  return canvas;
}
