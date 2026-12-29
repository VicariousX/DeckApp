import type { UserCardArt } from "../types/deckAppCard";
import { scryfallCdnImage } from "../utils/scryfall";

/**
 * How a picture sits in a wider space: which part shows (0 to 100, like object-position) and how close.
 * Zoom 0 shows the whole picture, 1 fills the space, and more goes closer. The same numbers
 * therefore look alike in spaces of different shapes.
 */
export type ArtFrame = { x: number; y: number; zoom: number };

export const MAX_ZOOM = 4;

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function tidyFrame({ x, y, zoom }: ArtFrame): ArtFrame {
  const round = (n: number) => Math.round(n * 100) / 100;
  return { x: round(clamp(x, 0, 100)), y: round(clamp(y, 0, 100)), zoom: round(clamp(zoom, 0, MAX_ZOOM)) };
}

/**
 * Where a picture sits until someone moves it. A whole card (a proxy or an upload) starts
 * at its art, a little closer so the border stays out.
 */
export function startFrame(width: number, height: number): ArtFrame {
  return height > width ? { x: 50, y: 26, zoom: 1.16 } : { x: 50, y: 30, zoom: 1 };
}

/** The art alone when Scryfall has the card picture, otherwise the picture itself. */
export function artOnly(cardImage: string): string {
  return cardImage.replace(
    /^(https:\/\/cards\.scryfall\.io\/)(?:small|normal|large|png|border_crop)(\/.+?)\.(?:jpg|png)/,
    "$1art_crop$2.jpg"
  );
}

/** The picture someone chose for a card: their own upload or proxy, then their printing, then the deck's. */
export function chosenArt(
  art: Pick<UserCardArt, "custom_front_path" | "preferred_scryfall_id" | "updated_at"> | null | undefined,
  deckPrinting: string,
  publicUrl: (path: string) => string
): string {
  const upload = art?.custom_front_path ? publicUrl(art.custom_front_path) : "";
  // A new upload can reuse the old address, so the date keeps an old copy from showing.
  if (upload) return `${upload}?v=${Date.parse(art?.updated_at ?? "") || 0}`;
  return scryfallCdnImage(art?.preferred_scryfall_id || deckPrinting, "art_crop");
}

export type Size = { width: number; height: number };

function scales(box: Size, picture: Size) {
  const wide = box.width / picture.width;
  const tall = box.height / picture.height;
  return { whole: Math.min(wide, tall), fill: Math.max(wide, tall) };
}

function scaleAt(zoom: number, box: Size, picture: Size) {
  const { whole, fill } = scales(box, picture);
  return zoom >= 1 ? fill * zoom : whole * (fill / whole) ** zoom;
}

/** Where the picture goes, in the space's own pixels. */
export function placeFrame(frame: ArtFrame, box: Size, picture: Size) {
  const scale = scaleAt(frame.zoom, box, picture);
  const width = picture.width * scale;
  const height = picture.height * scale;
  return { width, height, left: ((box.width - width) * frame.x) / 100, top: ((box.height - height) * frame.y) / 100 };
}

/** Moves the picture with the pointer. A side that fits exactly stays put. */
export function panFrame(frame: ArtFrame, dx: number, dy: number, box: Size, picture: Size): ArtFrame {
  const { width, height } = placeFrame(frame, box, picture);
  const spareX = box.width - width;
  const spareY = box.height - height;
  return tidyFrame({
    ...frame,
    x: Math.abs(spareX) > 1 ? frame.x + (dx / spareX) * 100 : frame.x,
    y: Math.abs(spareY) > 1 ? frame.y + (dy / spareY) * 100 : frame.y,
  });
}

/** Makes the picture this many times bigger, down to the whole picture. */
export function zoomFrame(frame: ArtFrame, times: number, box: Size, picture: Size): ArtFrame {
  const { whole, fill } = scales(box, picture);
  const scale = scaleAt(frame.zoom, box, picture) * times;
  const zoom = scale >= fill ? scale / fill : fill / whole > 1.01 ? Math.log(scale / whole) / Math.log(fill / whole) : 1;
  return tidyFrame({ ...frame, zoom });
}

/** The same picture keeps its key when only a cache mark on its address changes. */
const pictureKey = (src: string) => src.split("?")[0];

/** A position belongs to one picture, so choosing other art starts fresh. */
export function writeFrame(src: string, frame: ArtFrame | null): string | null {
  return frame ? JSON.stringify({ frame: { image: pictureKey(src), ...tidyFrame(frame) } }) : null;
}

export function readFrame(saved: string | null | undefined, src: string): ArtFrame | null {
  if (!saved) return null;
  try {
    const frame = (JSON.parse(saved) as { frame?: ArtFrame & { image?: string } }).frame;
    if (!frame || frame.image !== pictureKey(src)) return null;
    if (![frame.x, frame.y, frame.zoom].every(Number.isFinite)) return null;
    return tidyFrame(frame);
  } catch {
    return null;
  }
}
