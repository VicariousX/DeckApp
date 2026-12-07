import { useEffect, useRef } from "react";
import { useTheme } from "../theme/ThemeProvider";
import type { MidStyle } from "../theme/midground";
import styles from "./AmbientBackdrop.module.css";

const PAINTED: MidStyle[] = ["wash", "echo", "grain", "veil", "sheen", "ring"];

/**
 * Background is the stage color. Up to five midgrounds sit on it.
 * The foreground (the page) is a sibling, not a child of this layer.
 */
export function AmbientBackdrop() {
  const { mids } = useTheme();
  const raf = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    let last = -1;

    function tick() {
      if (document.documentElement.hasAttribute("data-scroll-lock")) {
        raf.current = requestAnimationFrame(tick);
        return;
      }
      const y = window.scrollY || 0;
      if (Math.abs(y - last) >= 0.5) {
        const t = Math.min(1, y / 1200);
        root.style.setProperty("--scroll-y", String(y));
        root.style.setProperty("--scroll-t", t.toFixed(4));
        last = y;
      }
      raf.current = requestAnimationFrame(tick);
    }

    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
    };
  }, []);

  return (
    <div className={styles.root} aria-hidden>
      <div className={styles.vignette} />
      {mids.map((style, slot) =>
        PAINTED.includes(style) ? <div key={`${slot}-${style}`} className={styles[style]} /> : null
      )}
    </div>
  );
}
