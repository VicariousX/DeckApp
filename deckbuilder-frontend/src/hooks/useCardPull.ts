import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { haptic } from "../lib/haptics";
import type { Plan } from "../lib/web/edit";

/** A card that was picked up, and the bubble it was in, if it came from one. */
export type Grip = { card: string; from?: string };
/** Where it is now. Without a bubble, it is outside all of them. */
export type MapPlace = { bubble?: string; card?: string; near?: string; /** The links of a line it is on. */ tie?: string[]; /** On the right half of the card. */ with?: boolean };
export type Pull = { grip: Grip; touch: boolean; /** Where the pointer was when it started. */ x: number; y: number; place: MapPlace | null; plan: Plan | null };

const HOLD_MS = 260;
const TOUCH_SLOP = 9;
const MOUSE_SLOP = 5;
const EDGE = 60;
const FASTEST = 14;

/** The card of a bubble that is closest to a point. */
export function nearIn(bubble: Element, x: number, y: number): string | undefined {
  const far = (item: Element) => {
    const box = item.getBoundingClientRect();
    return Math.hypot((box.left + box.right) / 2 - x, (box.top + box.bottom) / 2 - y);
  };
  return [...bubble.querySelectorAll<HTMLElement>("[data-card]")].sort((a, b) => far(a) - far(b))[0]?.dataset.card;
}

/** What is under a point of the map, or null when that is outside `root`. */
function placeAt(root: HTMLElement, x: number, y: number): MapPlace | null {
  const el = document.elementFromPoint(x, y);
  if (!el || !root.contains(el)) return null;
  const bubble = el.closest<HTMLElement>("[data-bubble]");
  if (!bubble) return {};
  const on = el.closest<HTMLElement>("[data-card]");
  const card = on?.dataset.card;
  const box = on?.querySelector("circle")?.getBoundingClientRect();
  return { bubble: bubble.dataset.bubble, card, with: box && x > (box.left + box.right) / 2, near: nearIn(bubble, x, y), tie: el.closest<SVGElement>("[data-links]")?.dataset.links?.split(" ") };
}

/**
 * Pulls cards about on the map: with a mouse at once, with a finger after holding it still, as on the
 * deck page. What is marked `data-pull` can be pulled. The picture is moved by hand; the rest is only
 * drawn again when what a drop would do changes.
 */
export function useCardPull({ root, plan, onStart, onDrop }: {
  root: RefObject<HTMLElement | null>;
  plan: (grip: Grip, place: MapPlace) => Plan | null;
  onStart: () => void;
  onDrop: (grip: Grip, place: MapPlace, plan: Plan) => void;
}) {
  const [pull, setPull] = useState<Pull | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const latest = useRef({ plan, onStart, onDrop });
  useLayoutEffect(() => {
    latest.current = { plan, onStart, onDrop };
  });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let press: { id: number; x: number; y: number; grip: Grip; touch: boolean; timer: number } | null = null;
    let drag: { id: number; x: number; y: number; grip: Grip; place: MapPlace | null; plan: Plan | null } | null = null;
    let frame = 0;
    let killClick = false;

    function look() {
      if (!drag) return;
      const place = placeAt(el!, drag.x, drag.y);
      const next = place && latest.current.plan(drag.grip, place);
      const same = JSON.stringify([place?.bubble, place?.with, next]) === JSON.stringify([drag.place?.bubble, drag.place?.with, drag.plan]);
      drag.place = place;
      drag.plan = next;
      if (!same) setPull((now) => now && { ...now, place, plan: next });
    }

    function tick() {
      if (!drag) return;
      const map = el!.querySelector<HTMLElement>("[data-map]");
      const box = map?.getBoundingClientRect();
      if (map && box && drag.x > box.left && drag.x < box.right) {
        const up = box.top + EDGE - drag.y;
        const down = drag.y - box.bottom + EDGE;
        if (up > 0 && up < EDGE * 2) map.scrollTop -= Math.min(1, up / EDGE) * FASTEST;
        else if (down > 0 && down < EDGE * 1.5) map.scrollTop += Math.min(1, down / EDGE) * FASTEST;
      }
      if (ghost.current) {
        ghost.current.style.transform = `translate(${drag.x}px, ${drag.y}px)`;
        // Keeps the words on screen near its sides.
        const half = (ghost.current.querySelector<HTMLElement>("[data-says]")?.offsetWidth ?? 0) / 2 + 8;
        ghost.current.style.setProperty("--nudge", `${Math.max(0, half - drag.x) + Math.min(0, window.innerWidth - half - drag.x)}px`);
      }
      look();
      frame = requestAnimationFrame(tick);
    }

    function start() {
      if (!press) return;
      window.clearTimeout(press.timer);
      const { id, x, y, grip, touch } = press;
      press = null;
      drag = { id, x, y, grip, place: null, plan: null };
      window.getSelection()?.removeAllRanges();
      if (touch) haptic(14);
      latest.current.onStart();
      setPull({ grip, touch, x, y, place: null, plan: null });
      frame = requestAnimationFrame(tick);
    }

    function finish(drop: boolean) {
      if (press) window.clearTimeout(press.timer);
      press = null;
      if (!drag) return;
      if (drop) look();
      cancelAnimationFrame(frame);
      const { grip, place, plan } = drag;
      drag = null;
      killClick = true;
      setPull(null);
      if (drop && place && plan) latest.current.onDrop(grip, place, plan);
    }

    /** The click that ends a drag comes right after. */
    const allowClicks = () => killClick && window.setTimeout(() => (killClick = false), 80);

    function down(e: PointerEvent) {
      killClick = false;
      if (press || drag) {
        // A second finger means something else.
        if (press) window.clearTimeout(press.timer);
        press = null;
        return;
      }
      const item = e.button === 0 && e.target instanceof Element && e.target.closest<HTMLElement>("[data-pull]");
      if (!item) return;
      const touch = e.pointerType !== "mouse";
      const grip = { card: item.dataset.card!, from: item.closest<HTMLElement>("[data-bubble]")?.dataset.bubble };
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, grip, touch, timer: touch ? window.setTimeout(start, HOLD_MS) : 0 };
    }

    function move(e: PointerEvent) {
      if (press?.id === e.pointerId) {
        const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
        if (!press.touch) {
          if (far > MOUSE_SLOP) start();
        } else if (far > TOUCH_SLOP) {
          window.clearTimeout(press.timer);
          press = null;
        }
      }
      if (drag?.id !== e.pointerId) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
    }

    function up(e: PointerEvent) {
      if (e.pointerId !== (drag ?? press)?.id) return;
      finish(e.type === "pointerup");
      allowClicks();
    }

    const stop = () => finish(false);
    function key(e: KeyboardEvent) {
      if (e.key !== "Escape" || !drag) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
    }
    /** Once a card is held, the finger moves it and not the page. */
    const touchMove = (e: TouchEvent) => drag && e.cancelable && e.preventDefault();
    /** Holding a finger down also asks for a menu. */
    const menu = (e: Event) => (drag || press?.touch) && e.preventDefault();
    /** The browser has its own way to drag pictures. */
    const native = (e: DragEvent) => e.target instanceof Element && e.target.closest("[data-pull]") && e.preventDefault();
    function click(e: MouseEvent) {
      if (!killClick) return;
      killClick = false;
      e.preventDefault();
      e.stopPropagation();
    }

    el.addEventListener("pointerdown", down);
    el.addEventListener("contextmenu", menu);
    el.addEventListener("dragstart", native);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", stop);
    window.addEventListener("keydown", key, true);
    window.addEventListener("touchmove", touchMove, { passive: false });
    window.addEventListener("click", click, true);
    return () => {
      if (press) window.clearTimeout(press.timer);
      cancelAnimationFrame(frame);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("contextmenu", menu);
      el.removeEventListener("dragstart", native);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("click", click, true);
    };
  }, [root]);

  return { pull, ghost };
}
