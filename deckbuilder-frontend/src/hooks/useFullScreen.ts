import { useEffect, useState } from "react";

/** The page shows only what is full screen while this is on <html>. See `data-full-screen` in the styles. */
const MARK = "data-full-screen";

/**
 * Lets one part of a page take the whole window, and the whole screen where the browser can. The screen is
 * asked for the document, not the part, so menus and dialogs that open elsewhere in the page still show.
 * `holdEscape` is for when Escape has something else to close first.
 */
export function useFullScreen(holdEscape: boolean) {
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    root.setAttribute(MARK, "");
    // Without support, as on iPhones, or when refused, filling the window is all there is.
    let gone = false;
    void root.requestFullscreen?.().then(() => {
      if (gone) return document.exitFullscreen();
    }).catch(() => {});
    // Escape is the browser's while it has the screen, and it only tells afterwards.
    const changed = () => !document.fullscreenElement && setFull(false);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      gone = true;
      root.removeAttribute(MARK);
      document.removeEventListener("fullscreenchange", changed);
      if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
    };
  }, [full]);

  useEffect(() => {
    if (!full || holdEscape) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=dialog]")) setFull(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [full, holdEscape]);

  return { full, toggle: () => setFull((now) => !now) };
}
