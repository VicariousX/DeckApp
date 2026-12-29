import { useLayoutEffect, useState, type RefObject } from "react";

/** How many columns of a width fit in an element, kept up to date as it changes size. */
export function useColumnFit(ref: RefObject<HTMLElement | null>, column: number, gap: number): number {
  const [fits, setFits] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setFits(Math.max(1, Math.floor((el.clientWidth + gap) / (column + gap))));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, column, gap]);
  return fits;
}
