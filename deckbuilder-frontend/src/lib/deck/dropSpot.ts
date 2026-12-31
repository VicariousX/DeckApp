import { parseDropId, type DropAnchor, type DropTarget } from "./cardDrop";

/**
 * Finds the place under the pointer from what is on screen. The views only mark their parts:
 *   data-drop       a place cards can be dropped, by its drop id
 *   data-drop-bar   the bar of places shown while dragging
 *   data-flow       "grid" where cards run left to right
 *   data-drag-card  a card, by its id
 *   data-col        a column that can be moved, with its board and position
 */

/** The line that shows where something will land, in viewport pixels. */
export type DropLine = { x: number; y: number; length: number; upright: boolean };

export type CardSpot = { zone: HTMLElement; target: DropTarget; anchor?: DropAnchor; line?: DropLine };
export type ColumnSpot = { zone: HTMLElement; key: string; line: DropLine };

/** Empty space this close to a column still counts as the column. */
const NEAR = 10;
/** And this far below one. Further down, the column may be off the screen. */
const BELOW = 240;

/** The column above or beside a point in a board's empty space. */
function columnNear(board: HTMLElement, selector: string, x: number, y: number): HTMLElement | null {
  let best: HTMLElement | null = null;
  let least = Infinity;
  for (const column of board.querySelectorAll<HTMLElement>(selector)) {
    const r = column.getBoundingClientRect();
    if (x < r.left - NEAR || x > r.right + NEAR || y < r.top) continue;
    const gap = Math.max(0, y - r.bottom);
    if (gap < least && gap <= BELOW) {
      least = gap;
      best = column;
    }
  }
  return best;
}

function cardsIn(zone: HTMLElement) {
  return [...zone.querySelectorAll<HTMLElement>("[data-drag-card]")].filter((card) => card.closest("[data-drop]") === zone);
}

/** Which gap between the cards a point is in, counted from 0 at the start. */
export function gapAt(rects: Pick<DOMRect, "top" | "bottom" | "left" | "right">[], x: number, y: number, grid: boolean): number {
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (grid) {
      if (y < r.top || (y <= r.bottom && x < (r.left + r.right) / 2)) return i;
    } else {
      // Cards in a stack cover each other, so only the part down to the next one counts.
      const end = i + 1 < rects.length ? rects[i + 1].top : r.bottom;
      if (y < (r.top + end) / 2) return i;
    }
  }
  return rects.length;
}

export function cardSpot(x: number, y: number, moving: ReadonlySet<string>, from: Element | null): CardSpot | null {
  let zone = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]") ?? null;
  if (!zone) return null;
  if (zone.closest("[data-drop-bar]")) {
    const target = parseDropId(zone.dataset.drop);
    return target && { zone, target };
  }
  if (zone.dataset.drop?.startsWith("board:")) {
    const own = zone.dataset.drop;
    zone = columnNear(zone, "[data-drop]:not([data-drop^='board:'])", x, y) ?? zone;
    if (zone.dataset.drop === own && zone.dataset.flow !== "grid") return { zone, target: parseDropId(own)! };
  }
  const target = parseDropId(zone.dataset.drop);
  if (!target) return null;

  const cards = cardsIn(zone);
  const held = cards.map((card) => moving.has(card.dataset.dragCard ?? ""));
  const first = held.indexOf(true);
  const last = held.lastIndexOf(true);
  const grid = zone.dataset.flow === "grid";
  const rects = cards.map((card) => card.getBoundingClientRect());
  const at = gapAt(rects, x, y, grid);
  // Back where they came from, in one piece: nothing to put anywhere.
  const home = first >= 0 && zone.contains(from) && at >= first && at <= last + 1 && held.slice(first, last + 1).every(Boolean);
  if (home || !cards.length) return { zone, target };

  let anchor: DropAnchor | undefined;
  for (let i = at; i < cards.length && !anchor; i += 1) if (!held[i]) anchor = { id: cards[i].dataset.dragCard!, side: "before" };
  for (let i = at - 1; i >= 0 && !anchor; i -= 1) if (!held[i]) anchor = { id: cards[i].dataset.dragCard!, side: "after" };
  const box = rects[Math.min(at, rects.length - 1)];
  let line: DropLine;
  if (grid) {
    // At the end of a row the line stays in that row.
    const before = at > 0 && (at === rects.length || (rects[at].top > y && rects[at - 1].bottom >= y)) ? rects[at - 1] : null;
    line = { x: before ? before.right + 5 : box.left - 5, y: (before ?? box).top, length: (before ?? box).height, upright: true };
  } else {
    line = { x: box.left, y: at < rects.length ? box.top : box.bottom, length: box.width, upright: false };
  }
  return { zone, target, anchor, line };
}

/** The column whose place a dragged one would take. */
export function columnSpot(x: number, y: number, held: HTMLElement): ColumnSpot | null {
  const board = held.dataset.cols;
  const selector = `[data-col][data-cols="${board}"]`;
  const hit = document.elementFromPoint(x, y);
  const area = hit?.closest<HTMLElement>("[data-drop^='board:']");
  const zone = hit?.closest<HTMLElement>(selector) ?? (area ? columnNear(area, selector, x, y) : null);
  if (!zone || zone.dataset.col === held.dataset.col) return null;
  const forward = Number(zone.dataset.colAt) > Number(held.dataset.colAt);
  const r = zone.getBoundingClientRect();
  const h = held.getBoundingClientRect();
  const stacked = Math.min(r.right, h.right) - Math.max(r.left, h.left) > r.width / 2;
  const line = stacked
    ? { x: r.left, y: forward ? r.bottom + 6 : r.top - 6, length: r.width, upright: false }
    : { x: forward ? r.right + 6 : r.left - 6, y: r.top, length: r.height, upright: true };
  return { zone, key: zone.dataset.col!, line };
}
