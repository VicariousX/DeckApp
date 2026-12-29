import { CARD_H, CARD_W, renderTemplate, type OverlayTemplate, type ProxyFields } from "./overlayTemplates";

export type ProxyDesign = {
  template: OverlayTemplate;
  fields: ProxyFields;
  art: HTMLImageElement | null;
  offset: { x: number; y: number };
  scale: number;
  artColor: string;
};

async function drawOffscreen(design: ProxyDesign): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not draw the card.");
  await renderTemplate(ctx, design.template, design.fields, design.art, design.offset, design.scale, design.artColor);
  return canvas;
}

const latest = new WeakMap<HTMLCanvasElement, number>();

/**
 * Draws a design onto a visible canvas. Drawing waits for symbols and brushes,
 * so each run works on its own canvas and only the newest one is shown.
 */
export async function drawProxy(target: HTMLCanvasElement, design: ProxyDesign): Promise<void> {
  const run = (latest.get(target) ?? 0) + 1;
  latest.set(target, run);
  const drawn = await drawOffscreen(design);
  if (latest.get(target) !== run) return;
  target.getContext("2d")?.drawImage(drawn, 0, 0);
}

/** The finished card as a PNG, drawn from the design and not from what is on screen. */
export async function proxyBlob(design: ProxyDesign): Promise<Blob> {
  const canvas = await drawOffscreen(design);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not export the card.");
  return blob;
}
