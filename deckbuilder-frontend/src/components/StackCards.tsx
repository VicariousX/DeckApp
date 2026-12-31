import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { DRAG_EVENT } from "./CardDragLayer";
import styles from "../pages/DeckBuilderPage.module.css";

const StackHoverContext = createContext<number | null>(null);

/** Index of the card currently being revealed in this stack, or null. */
export function useStackHoverIndex() {
  return useContext(StackHoverContext);
}

type Props = {
  count: number;
  className?: string;
  children: ReactNode;
  /** On touch, a tap locks the revealed card instead of following the pointer. */
  lockOnTap?: boolean;
  /** When set, this stack shows only that card. Null clears it. Omit for pointer hover. */
  revealIndex?: number | null;
};

type CardRect = {
  idx: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  midY: number;
};

function readCardRects(container: HTMLElement): CardRect[] {
  const nodes = container.querySelectorAll<HTMLElement>("[data-stack-idx]");
  const out: CardRect[] = [];
  nodes.forEach((node) => {
    const raw = node.getAttribute("data-stack-idx");
    if (raw == null) return;
    const idx = Number(raw);
    if (!Number.isFinite(idx)) return;
    const r = node.getBoundingClientRect();
    out.push({
      idx,
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      midY: (r.top + r.bottom) / 2,
    });
  });
  out.sort((a, b) => a.idx - b.idx);
  return out;
}

/**
 * Stack container: reveal is driven by which card the pointer is over using
 * live visual bounding boxes (so shifted "front" cards remain reachable).
 * Gaps between cards never clear the reveal — they hand off to the nearest card.
 */
export function StackCards({
  count,
  className,
  children,
  lockOnTap = false,
  revealIndex,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const hoverIdxRef = useRef<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const lockedRef = useRef(false);
  const controlled = revealIndex !== undefined;
  const shown = controlled ? (revealIndex ?? null) : hoverIdx;

  const setHover = useCallback((idx: number | null) => {
    if (hoverIdxRef.current === idx) return;
    hoverIdxRef.current = idx;
    setHoverIdx(idx);
  }, []);

  const updateHoverFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = ref.current;
      if (!el || count <= 0) {
        setHover(null);
        return;
      }

      const rect = el.getBoundingClientRect();
      if (
        clientY < rect.top ||
        clientY > rect.bottom ||
        clientX < rect.left ||
        clientX > rect.right
      ) {
        setHover(null);
        return;
      }

      const cards = readCardRects(el);
      if (cards.length === 0) {
        setHover(null);
        return;
      }

      // 1) Direct hit on a card's current visual box (includes translateY)
      const hits = cards.filter(
        (c) =>
          clientY >= c.top &&
          clientY <= c.bottom &&
          clientX >= c.left &&
          clientX <= c.right
      );
      if (hits.length > 0) {
        // Prefer the topmost painted card (highest index) when boxes overlap
        hits.sort((a, b) => b.idx - a.idx);
        setHover(hits[0].idx);
        return;
      }

      // 2) In a gap inside the stack — hand off to nearest card by Y, never collapse
      let best = cards[0];
      let bestDist = Math.abs(clientY - best.midY);
      for (let i = 1; i < cards.length; i++) {
        const d = Math.abs(clientY - cards[i].midY);
        if (d < bestDist) {
          best = cards[i];
          bestDist = d;
        }
      }
      setHover(best.idx);
    },
    [count, setHover]
  );

  // A stack that opens under a dragged card would move the places it can land.
  useEffect(() => {
    const close = () => setHover(null);
    window.addEventListener(DRAG_EVENT, close);
    return () => window.removeEventListener(DRAG_EVENT, close);
  }, [setHover]);

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (document.documentElement.hasAttribute("data-card-drag")) return;
    updateHoverFromPointer(e.clientX, e.clientY);
  }

  function onPointerLeave() {
    if (lockedRef.current) return;
    setHover(null);
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (controlled || !lockOnTap) return;
    updateHoverFromPointer(e.clientX, e.clientY);
    lockedRef.current = hoverIdxRef.current != null;
  }

  useEffect(() => {
    if (!lockOnTap) return;
    function unreveal() {
      lockedRef.current = false;
      setHover(null);
    }
    window.addEventListener("deckapp:unreveal", unreveal);
    return () => window.removeEventListener("deckapp:unreveal", unreveal);
  }, [lockOnTap, setHover]);

  return (
    <StackHoverContext.Provider value={shown}>
      <div
        ref={ref}
        className={`${styles.stackCards}${className ? ` ${className}` : ""}`}
        data-hover-idx={shown === null ? undefined : String(shown)}
        data-hover-end={shown != null && shown >= count - 1 ? "" : undefined}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerUp={onPointerUp}
      >
        {children}
      </div>
    </StackHoverContext.Provider>
  );
}
