import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { litStage } from "../theme/cast";
import { useTheme } from "../theme/ThemeProvider";
import { SimpleField } from "./SimpleField";
import { StudioScene } from "./StudioScene";
import styles from "./AmbientBackdrop.module.css";

const PORTRAIT = "(orientation: portrait)";
const watchPortrait = (listener: () => void) => {
  const query = window.matchMedia(PORTRAIT);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** The page's background: the stage, and on it the Simple field or the Studio scene. The Image-Map covers both. */
export function AmbientBackdrop() {
  const { scene, simple, simpleDesign, themeScope, activeColors, mode, stage, lampTint } = useTheme();
  const onPage = themeScope === "background" || themeScope === "both";
  const lit = useMemo(() => litStage(stage, lampTint, activeColors), [stage, lampTint, activeColors]);
  const tall = useSyncExternalStore(watchPortrait, () => window.matchMedia(PORTRAIT).matches);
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
        root.style.setProperty("--scroll-t", Math.min(1, y / 1200).toFixed(4));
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
      {onPage && simple && <SimpleField design={simpleDesign} />}
      {onPage && !simple && mode === "standard" && <StudioScene scene={scene} colors={activeColors} stage={lit} tall={tall} className={styles.scene} />}
    </div>
  );
}
