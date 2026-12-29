/** How a picture sits in a wider space: which part shows (0 to 100, like object-position) and how close. */
export type ArtFrame = { x: number; y: number; zoom: number };

export const MAX_ZOOM = 4;

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function tidyFrame({ x, y, zoom }: ArtFrame): ArtFrame {
  const round = (n: number) => Math.round(n * 100) / 100;
  return { x: round(clamp(x, 0, 100)), y: round(clamp(y, 0, 100)), zoom: round(clamp(zoom, 1, MAX_ZOOM)) };
}

/**
 * Where a picture sits until someone moves it. A whole card (a proxy or an upload) starts
 * at its art, a little closer so the border stays out.
 */
export function startFrame(width: number, height: number): ArtFrame {
  return height > width ? { x: 50, y: 26, zoom: 1.12 } : { x: 50, y: 30, zoom: 1 };
}

/** The art alone when Scryfall has the card picture, otherwise the picture itself. */
export function artOnly(cardImage: string): string {
  return cardImage.replace(
    /^(https:\/\/cards\.scryfall\.io\/)(?:small|normal|large|png|border_crop)(\/.+?)\.(?:jpg|png)/,
    "$1art_crop$2.jpg"
  );
}

type Size = { width: number; height: number };

/** Moves the picture with the pointer. A side with no spare picture stays put. */
export function panFrame(frame: ArtFrame, dx: number, dy: number, box: Size, picture: Size): ArtFrame {
  const cover = Math.max(box.width / picture.width, box.height / picture.height) * frame.zoom;
  const spareX = picture.width * cover - box.width;
  const spareY = picture.height * cover - box.height;
  return tidyFrame({
    ...frame,
    x: spareX > 1 ? frame.x - (dx / spareX) * 100 : frame.x,
    y: spareY > 1 ? frame.y - (dy / spareY) * 100 : frame.y,
  });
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
