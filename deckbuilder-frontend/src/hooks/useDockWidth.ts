import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";

const KEY = "deckapp.deckSearchWidth";
const MIN = 320;
/** Room the deck always keeps. */
const DECK_MIN = 420;
const STEP = 24;

function maxWidth() {
  return Math.max(MIN, window.innerWidth - DECK_MIN);
}

function clamp(width: number) {
  return Math.round(Math.min(maxWidth(), Math.max(MIN, width)));
}

function readWidth(): number | null {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

function saveWidth(width: number | null) {
  try {
    if (width == null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(width));
  } catch {
    /* The width still applies until the page is reloaded. */
  }
}

/**
 * Width of the search panel beside the deck. Null keeps the default from the stylesheet.
 * Returns the props for the separator that resizes it.
 */
export function useDockWidth(on: boolean) {
  const [width, setWidth] = useState(readWidth);
  const [viewport, setViewport] = useState(() => window.innerWidth);
  // Fitted when used, so a narrow window does not overwrite the width that was chosen.
  const shown = width == null ? null : clamp(width);

  useEffect(() => {
    const onResize = () => setViewport(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!on || shown == null) return;
    const root = document.documentElement;
    root.style.setProperty("--deck-search-w", `${shown}px`);
    return () => {
      root.style.removeProperty("--deck-search-w");
    };
  }, [on, shown]);

  function choose(next: number) {
    const fitted = clamp(next);
    setWidth(fitted);
    saveWidth(fitted);
  }

  return {
    role: "separator",
    tabIndex: 0,
    "aria-orientation": "vertical" as const,
    "aria-label": "Resize search",
    "aria-valuemin": MIN,
    "aria-valuemax": maxWidth(),
    "aria-valuenow": shown ?? clamp(Math.min(440, viewport * 0.44)),
    title: "Drag to resize, double-click to reset",
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.focus();
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        choose(document.documentElement.clientWidth - e.clientX);
      }
    },
    onDoubleClick() {
      setWidth(null);
      saveWidth(null);
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const now = e.currentTarget.parentElement?.offsetWidth || MIN;
      choose(now + (e.key === "ArrowLeft" ? STEP : -STEP));
    },
  };
}
