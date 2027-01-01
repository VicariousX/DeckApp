import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DropPlan } from "../lib/deck/cardDrop";
import { cardSpot, columnSpot, type CardSpot, type ColumnSpot, type DropLine } from "../lib/deck/dropSpot";
import { haptic } from "../lib/haptics";
import type { DeckBoard, DeckCard } from "../types/deck";
import styles from "./CardDragLayer.module.css";

/** Sent when a drag starts, so parts that follow the pointer can let go. */
export const DRAG_EVENT = "deckapp:card-drag";

export type DropPlace = { id: string; label: string };

export type PickHow = {
  /** Every card in the order they are on screen, once for each place it is shown. */
  shown: string[];
  /** Where the pressed one is in that list. */
  at: number;
  /** Shift is held: everything from the last one to this one. */
  range: boolean;
  /** Started by holding a finger on the card. */
  held: boolean;
};

type Props = {
  cards: DeckCard[];
  /** Cards that move together when one of them is dragged. */
  picked: ReadonlySet<string>;
  /** Plain clicks pick cards instead of opening them. */
  picking: boolean;
  /** Clicks belong to something else for now, such as the link maker. */
  canPick: boolean;
  asPictures: boolean;
  /** Rows of places on the bar that shows while dragging. */
  places: DropPlace[][];
  imageFor: (card: DeckCard) => string | undefined;
  plan: (ids: string[], spot: CardSpot) => DropPlan | { blocked: string } | null;
  /** Returns the id to land on, if the card is still on screen. */
  onDrop: (ids: string[], plan: DropPlan) => string | null;
  onMoveColumn: (board: DeckBoard, from: string, to: string) => void;
  onPick: (id: string, how: PickHow) => void;
};

type Held =
  | { kind: "cards"; ids: string[]; width: number; grab: { x: number; y: number }; touch: boolean; low: boolean }
  | { kind: "column"; label: string; touch: boolean };

const HOLD_MS = 260;
const TOUCH_SLOP = 9;
const MOUSE_SLOP = 5;
const EDGE = 84;
const FASTEST = 18;
/** Parts of a card or a heading that have their own use for a press. */
const OWN_PRESS = "[data-no-drag], [data-peek-ui], input, select, textarea";

/** How fast to scroll for a pointer this close to an edge. */
function pull(at: number, start: number, end: number) {
  if (at < start + EDGE) return -FASTEST * Math.min(1, (start + EDGE - at) / EDGE);
  if (at > end - EDGE) return FASTEST * Math.min(1, (at - end + EDGE) / EDGE);
  return 0;
}

const shownCards = () => [...document.querySelectorAll<HTMLElement>("[data-drag-card]")];
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Dragging and picking for everything on the page that is marked as a card or a column.
 * It listens on the document, and moves its own picture and line directly, so the deck itself
 * is not drawn again until something is dropped.
 */
export function CardDragLayer(props: Props) {
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const [held, setHeld] = useState<Held | null>(null);
  const [says, setSays] = useState<{ text: string; blocked: boolean } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const lineEl = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  /** Where the pointer is, so the picture starts out in the right place. */
  const point = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const root = document.documentElement;
    let press: { id: number; x: number; y: number; el: HTMLElement; column: boolean; touch: boolean; timer: number } | null = null;
    let drag: { id: number; el: HTMLElement; ids: string[]; column: boolean; touch: boolean; moved: boolean; x: number; y: number } | null = null;
    let over: { spot: CardSpot; plan: DropPlan } | null = null;
    let overColumn: ColumnSpot | null = null;
    let lit: HTMLElement | null = null;
    let frame = 0;
    let killClick = false;
    /** Goes up with each drag, so the end of one can't clear the next. */
    let round = 0;

    function light(zone: HTMLElement | null) {
      if (zone === lit) return;
      lit?.removeAttribute("data-drop-over");
      zone?.setAttribute("data-drop-over", "");
      lit = zone;
    }

    function showLine(line: DropLine | undefined) {
      const el = lineEl.current;
      if (!el) return;
      el.style.display = line ? "" : "none";
      if (!line) return;
      el.style.transform = `translate(${line.x}px, ${line.y}px)`;
      el.style.width = line.upright ? "" : `${line.length}px`;
      el.style.height = line.upright ? `${line.length}px` : "";
      el.toggleAttribute("data-upright", line.upright);
    }

    function tell(text: string | null, blocked = false) {
      setSays((now) => (now?.text === text && now?.blocked === blocked ? now : text ? { text, blocked } : null));
    }

    function look() {
      if (!drag) return;
      if (drag.column) {
        overColumn = columnSpot(drag.x, drag.y, drag.el);
        showLine(overColumn?.line);
        return;
      }
      const spot = cardSpot(drag.x, drag.y, new Set(drag.ids), drag.el);
      const plan = spot && latest.current.plan(drag.ids, spot);
      if (!spot || !plan) {
        over = null;
        light(null);
        showLine(undefined);
        tell(null);
        return;
      }
      if ("blocked" in plan) {
        over = null;
        light(null);
        showLine(undefined);
        tell(plan.blocked, true);
        return;
      }
      over = { spot, plan };
      // In a grid the line says enough. Lighting up the whole board would drown it.
      light(plan.anchor && spot.zone.dataset.flow === "grid" ? null : spot.zone);
      showLine(plan.anchor && spot.line);
      tell(plan.says);
    }

    function scroll() {
      if (!drag) return;
      const { x, y } = drag;
      const box = bar.current?.getBoundingClientRect();
      if (box && y >= box.top && y <= box.bottom && x >= box.left && x <= box.right) {
        for (const row of bar.current!.querySelectorAll<HTMLElement>("[data-row]")) {
          const r = row.getBoundingClientRect();
          if (y >= r.top && y <= r.bottom) row.scrollLeft += pull(x, r.left, r.right) / 2;
        }
        return;
      }
      const top = box && box.top < 100 ? box.bottom : 0;
      const bottom = box && box.top >= 100 ? box.top : window.innerHeight;
      const by = pull(y, top, bottom);
      if (by) window.scrollBy({ top: by, behavior: "instant" });
    }

    function follow(x: number, y: number) {
      const el = ghost.current;
      if (!el) return;
      el.style.transform = `translate(${x}px, ${y}px)`;
      // Keeps the words on screen near its sides.
      el.toggleAttribute("data-left", x > window.innerWidth - 260);
      el.style.setProperty("--nudge", `${Math.max(0, 92 - x) + Math.min(0, window.innerWidth - 92 - x)}px`);
    }

    function tick() {
      if (!drag) return;
      if (drag.moved) {
        scroll();
        follow(drag.x, drag.y);
        look();
      }
      frame = requestAnimationFrame(tick);
    }

    /** The picture appears once the pointer moves, so holding a card still can mean something else. */
    function lift() {
      if (!drag || drag.moved) return;
      drag.moved = true;
      point.current = { x: drag.x, y: drag.y };
      const { el, touch } = drag;
      if (drag.column) {
        setHeld({ kind: "column", label: el.dataset.colName ?? "", touch });
        return;
      }
      const r = el.getBoundingClientRect();
      setHeld({
        kind: "cards",
        ids: drag.ids,
        width: r.width,
        grab: { x: drag.x - r.left, y: drag.y - r.top },
        touch,
        low: drag.y > window.innerHeight / 2,
      });
    }

    function start() {
      if (!press) return;
      window.clearTimeout(press.timer);
      const { el, column, touch, id, x, y } = press;
      press = null;
      if (!el.isConnected) return;
      const own = el.dataset.dragCard ?? "";
      const { picked } = latest.current;
      const ids = column ? [] : picked.has(own) ? [...new Set(shownCards().map((c) => c.dataset.dragCard!))].filter((c) => picked.has(c)) : [own];
      drag = { id, el, ids, column, touch, moved: false, x, y };
      round += 1;
      window.getSelection()?.removeAllRanges();
      root.setAttribute("data-card-drag", column ? "column" : "cards");
      window.dispatchEvent(new Event(DRAG_EVENT));
      if (column) el.setAttribute("data-held", "");
      else for (const card of shownCards()) if (ids.includes(card.dataset.dragCard!)) card.setAttribute("data-held", "");
      if (touch) haptic(14);
      else lift();
      frame = requestAnimationFrame(tick);
    }

    function letGo() {
      cancelAnimationFrame(frame);
      light(null);
      showLine(undefined);
      tell(null);
      over = null;
      overColumn = null;
      drag = null;
      root.removeAttribute("data-card-drag");
      for (const el of document.querySelectorAll("[data-held]")) el.removeAttribute("data-held");
      killClick = true;
    }

    /** The click that ends a drag comes right after the button is let go, which can be well after Escape. */
    function allowClicks() {
      if (!killClick) return;
      window.setTimeout(() => {
        killClick = false;
      }, 80);
    }

    /** Send the picture to where its card is now, then take it away. */
    function settle(find: () => Element | null | undefined) {
      const mine = round;
      const clear = () => {
        if (mine === round) setHeld(null);
      };
      // The deck is drawn again before the card's new place can be measured.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (mine !== round) return;
          const el = ghost.current;
          const card = el?.firstElementChild;
          if (!el || !card || calm()) return clear();
          const to = find()?.getBoundingClientRect();
          const from = card.getBoundingClientRect();
          const seen = to && to.width > 0 && to.bottom > 0 && to.top < window.innerHeight;
          const now = el.style.transform;
          const there = seen
            ? { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) ${now}`, opacity: 0.85 }
            : { transform: now, opacity: 0 };
          const run = el.animate([{ transform: now, opacity: 1 }, there], { duration: seen ? 190 : 120, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "forwards" });
          run.finished.then(clear, clear);
        })
      );
    }

    function finish(drop: boolean) {
      if (!drag) return;
      if (drop && drag.moved) look();
      const { el, ids, column, moved, touch } = drag;
      const plan = drop ? over?.plan : undefined;
      const to = drop ? overColumn : null;
      letGo();
      if (!moved) {
        if (drop && touch && !column && latest.current.canPick) {
          const shown = shownCards();
          latest.current.onPick(ids[0] ?? "", { shown: shown.map((c) => c.dataset.dragCard!), at: shown.indexOf(el), range: false, held: true });
        }
        setHeld(null);
        return;
      }
      if (column) {
        if (to) latest.current.onMoveColumn(el.dataset.cols as DeckBoard, el.dataset.col!, to.key);
        setHeld(null);
        return;
      }
      if (!plan) {
        settle(() => el);
        return;
      }
      const id = latest.current.onDrop(ids, plan);
      const place = plan.tag ? `:${plan.tag}` : null;
      settle(() => {
        const all = shownCards().filter((card) => card.dataset.dragCard === id);
        // With tags, a card can be in several columns. It lands in the one it was dropped on.
        return all.find((card) => place && card.closest<HTMLElement>("[data-drop]")?.dataset.drop?.endsWith(place)) ?? all[0];
      });
    }

    function onDown(e: PointerEvent) {
      killClick = false;
      if (press || drag) {
        // A second finger means something other than dragging.
        if (press) window.clearTimeout(press.timer);
        press = null;
        return;
      }
      if (e.button !== 0 || !(e.target instanceof Element) || e.target.closest(OWN_PRESS)) return;
      const heading = e.target.closest("[data-col-handle]")?.closest<HTMLElement>("[data-col]");
      const el = heading ?? e.target.closest<HTMLElement>("[data-drag-card]");
      if (!el) return;
      const touch = e.pointerType !== "mouse";
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, el, column: Boolean(heading), touch, timer: touch ? window.setTimeout(start, HOLD_MS) : 0 };
    }

    function onMove(e: PointerEvent) {
      if (press && e.pointerId === press.id) {
        const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
        if (press.touch) {
          if (far > TOUCH_SLOP) {
            window.clearTimeout(press.timer);
            press = null;
          }
        } else if (far > MOUSE_SLOP) start();
      }
      if (!drag || e.pointerId !== drag.id) return;
      const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      if (!drag.moved && far <= TOUCH_SLOP && drag.touch) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      lift();
    }

    function onUp(e: PointerEvent) {
      if (press?.id === e.pointerId) {
        window.clearTimeout(press.timer);
        press = null;
      }
      if (drag?.id === e.pointerId) finish(true);
      allowClicks();
    }

    function stop() {
      if (press) window.clearTimeout(press.timer);
      press = null;
      finish(false);
    }

    function onCancel(e: PointerEvent) {
      if (e.pointerId === (drag ?? press)?.id) stop();
      allowClicks();
    }

    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || !drag) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
    }

    /** Once a card is held, the finger moves it and not the page. */
    function onTouchMove(e: TouchEvent) {
      if (drag && e.cancelable) e.preventDefault();
    }

    /** Holding a finger down also asks for a menu. */
    function onMenu(e: Event) {
      if (!drag && !press?.touch) return;
      e.preventDefault();
      e.stopPropagation();
    }

    /** The browser has its own way to drag pictures and links. */
    function onNativeDrag(e: DragEvent) {
      if (e.target instanceof Element && e.target.closest("[data-drag-card], [data-col-handle]")) e.preventDefault();
    }

    function onMouseDown(e: MouseEvent) {
      // Shift would select the text between two cards.
      if (e.shiftKey && latest.current.canPick && e.target instanceof Element && e.target.closest("[data-drag-card]") && !e.target.closest(OWN_PRESS)) e.preventDefault();
    }

    function onClick(e: MouseEvent) {
      if (killClick) {
        killClick = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const { canPick, picking, onPick } = latest.current;
      const range = e.shiftKey;
      if (!canPick || !(picking || range || e.metaKey || e.ctrlKey)) return;
      if (!(e.target instanceof Element) || e.target.closest(OWN_PRESS)) return;
      const el = e.target.closest<HTMLElement>("[data-drag-card]");
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const shown = shownCards();
      onPick(el.dataset.dragCard!, { shown: shown.map((c) => c.dataset.dragCard!), at: shown.indexOf(el), range, held: false });
    }

    document.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", stop);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("contextmenu", onMenu, true);
    document.addEventListener("dragstart", onNativeDrag, true);
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      if (press) window.clearTimeout(press.timer);
      if (drag) letGo();
      round += 1;
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("contextmenu", onMenu, true);
      document.removeEventListener("dragstart", onNativeDrag, true);
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (held && ghost.current) ghost.current.style.transform = `translate(${point.current.x}px, ${point.current.y}px)`;
  }, [held]);

  if (!held) return null;
  const cards = held.kind === "cards" ? held.ids.flatMap((id) => props.cards.find((card) => card.id === id) ?? []) : [];
  const rows = held.kind === "cards" ? props.places.filter((row) => row.length) : [];
  return createPortal(
    <>
      {rows.length > 0 && held.kind === "cards" && (
        <div ref={bar} className={styles.bar} data-drop-bar="" data-end={held.touch && !held.low ? "bottom" : "top"}>
          {rows.map((row) => (
            <div key={row[0].id} className={styles.row} data-row="">
              {row.map((place) => (
                <div key={place.id} className={styles.place} data-drop={place.id}>
                  {place.label}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <div ref={lineEl} className={styles.line} style={{ display: "none" }} />
      <div ref={ghost} className={styles.ghost} data-touch={held.touch ? "" : undefined} data-pictures={held.kind === "cards" && props.asPictures ? "" : undefined} aria-hidden="true">
        {held.kind === "column" ? (
          <div className={styles.chip}>{held.label}</div>
        ) : props.asPictures ? (
          <Pictures cards={cards} held={held} imageFor={props.imageFor} />
        ) : (
          <div className={styles.chip}>
            {cards[0]?.name}
            {cards.length > 1 && <span className={styles.count}>{cards.length}</span>}
          </div>
        )}
        {says && (
          <div className={styles.says} data-blocked={says.blocked ? "" : undefined}>
            {says.text}
          </div>
        )}
      </div>
    </>,
    document.body
  );
}

function Pictures({ cards, held, imageFor }: { cards: DeckCard[]; held: Extract<Held, { kind: "cards" }>; imageFor: Props["imageFor"] }) {
  // A finger hides what is under it, so the picture is smaller and sits above.
  const width = held.touch ? Math.min(held.width, 96) : held.width;
  const at = held.touch ? { left: -width / 2, top: -width * 1.4 - 28 } : { left: -held.grab.x, top: -held.grab.y };
  return (
    <div className={styles.pictures} style={{ width, ...at }}>
      {cards.slice(0, 3).map((card, i) => {
        const src = imageFor(card);
        return (
          <div key={card.id} className={styles.picture} style={{ transform: `translate(${i * 7}px, ${i * 7}px) rotate(${i * 2}deg)`, zIndex: 3 - i }}>
            {src ? <img src={src} alt="" /> : <span>{card.name}</span>}
          </div>
        );
      })}
      {cards.length > 1 && <span className={styles.count}>{cards.length}</span>}
    </div>
  );
}
