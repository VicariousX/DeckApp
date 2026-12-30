import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { WebCard, WebSlot } from "../../lib/web/graph";
import { CardWords } from "./CardWords";
import styles from "./CardPeek.module.css";

const WAIT = 280;

/** Read a card by pointing at it. */
export function CardPeek({ card, at, slot }: { card: WebCard; at: DOMRect; slot?: WebSlot }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), WAIT);
    return () => window.clearTimeout(timer);
  }, []);

  // The text comes in later and makes it taller, so it is placed again whenever its size changes.
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const place = () => {
      const { offsetWidth: w, offsetHeight: h } = el;
      const right = at.right + 12;
      el.style.left = `${Math.max(8, right + w > window.innerWidth - 8 ? at.left - w - 12 : right)}px`;
      el.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, at.top + at.height / 2 - h / 2))}px`;
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, at]);

  if (!open) return null;
  return createPortal(
    <div ref={box} className={styles.peek} role="tooltip">
      <h3>{card.card.name}</h3>
      {slot && (slot.role || slot.note) && (
        <p>
          {slot.role && <strong>{slot.role}.</strong>} {slot.note}
        </p>
      )}
      <CardWords name={card.card.name} />
    </div>,
    document.body
  );
}
