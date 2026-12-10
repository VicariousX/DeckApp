import { useEffect, useRef } from "react";
import { useTheme } from "../theme/ThemeProvider";
import { SimpleField } from "./SimpleField";
import styles from "./AmbientBackdrop.module.css";

/** The stage colors the field. Each style is composed on its own rules. */
export function AmbientBackdrop() {
  const { artwork, simple, simpleDesign, themeScope } = useTheme();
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
      {simple && (themeScope === "background" || themeScope === "both") && <SimpleField design={simpleDesign} />}
      {!simple && artwork.map((piece) =>
        piece.kind === "field" ? (
          <div
            key={piece.key}
            className={styles.field}
            style={{
              zIndex: piece.z,
              backgroundImage: piece.image,
              WebkitMaskImage: piece.mask,
              maskImage: piece.mask,
            }}
          />
        ) : (
          <div
            key={piece.key}
            className={piece.style ? styles[piece.style] : undefined}
            style={{
              zIndex: piece.z,
              opacity: piece.opacity,
              ["--paint" as string]: piece.color,
              ["--x" as string]: `${piece.x}%`,
              ["--y" as string]: `${piece.y}%`,
              ["--long" as string]: `${piece.long ?? piece.size ?? 10}%`,
              ["--wide" as string]: `${piece.wide ?? piece.size ?? 10}%`,
              ["--hold" as string]: `${piece.span ?? 40}%`,
              ["--fade" as string]: `${piece.size ?? 80}%`,
              ["--angle" as string]: `${piece.angle ?? 0}deg`,
            }}
          />
        )
      )}
    </div>
  );
}
