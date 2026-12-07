import { useEffect, useRef } from "react";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./AmbientBackdrop.module.css";

/** The stage colors the field. Each theme color paints the layers above it. */
export function AmbientBackdrop() {
  const { layers } = useTheme();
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
      {layers.map((layer) => (
        <div
          key={layer.key}
          className={styles[layer.style]}
          style={{
            opacity: layer.opacity,
            ["--paint" as string]: layer.color,
            ["--x" as string]: `${layer.x}%`,
            ["--y" as string]: `${layer.y}%`,
            ["--angle" as string]: `${layer.angle}deg`,
            ["--phase" as string]: `${layer.phase}px`,
            ["--size" as string]: `${layer.size}vmin`,
            zIndex: layer.z,
          }}
        />
      ))}
    </div>
  );
}
