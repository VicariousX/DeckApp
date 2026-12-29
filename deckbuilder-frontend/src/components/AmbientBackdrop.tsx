import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { litStage } from "../theme/cast";
import { useTheme } from "../theme/ThemeProvider";
import { onPage } from "../theme/simple";
import { LiveScene } from "./LiveScene";
import { StudioScene } from "./StudioScene";
import styles from "./AmbientBackdrop.module.css";

const PORTRAIT = "(orientation: portrait)";
const watchPortrait = (listener: () => void) => {
  const query = window.matchMedia(PORTRAIT);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** What is behind the page: the stage, and on it a drawn or a moving background. The Image-Map covers both. */
export function BackdropArt() {
  const { scene, backdrop, themeScope, activeColors, mode, stage, lampTint } = useTheme();
  const shown = onPage(themeScope) && mode === "standard" ? backdrop : "plain";
  const lit = useMemo(() => litStage(stage, lampTint, activeColors), [stage, lampTint, activeColors]);
  const tall = useSyncExternalStore(watchPortrait, () => window.matchMedia(PORTRAIT).matches);
  return (
    <>
      <div className={styles.vignette} />
      {(shown === "flow" || shown === "embers") && <LiveScene kind={shown} scene={scene} colors={activeColors} stage={lit} />}
      {shown === "scene" && <StudioScene scene={scene} colors={activeColors} stage={lit} tall={tall} className={styles.scene} />}
    </>
  );
}

export function AmbientBackdrop() {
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
      <BackdropArt />
    </div>
  );
}
