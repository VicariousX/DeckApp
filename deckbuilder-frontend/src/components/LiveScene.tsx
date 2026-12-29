import { memo, type CSSProperties } from "react";
import { adjustStage } from "../theme/contrast";
import { mostInk, strengthOf, type Scene } from "../theme/scene";
import type { Stage } from "../theme/stages";
import styles from "./LiveScene.module.css";

/** A number from 0 to 1 that is always the same for the same place, so a shuffled look can be saved. */
function chance(seed: number, place: number) {
  const value = Math.sin(seed * 127.1 + place * 311.7 + 74.7) * 43758.5453;
  return value - Math.floor(value);
}

const PATHS = [styles.pathA, styles.pathB, styles.pathC];

type Props = { kind: "flow" | "embers"; scene: Scene; colors: string[]; stage: Stage; /** Holds still, for the picker. */ still?: boolean };

/** The backgrounds that move. They only slide finished pictures around, which keeps them light on the device. */
export const LiveScene = memo(function LiveScene({ kind, scene, colors, stage, still }: Props) {
  const { text, muted } = adjustStage(stage);
  const strength = strengthOf(scene);
  const size = scene.size / 100;
  const shades = colors.slice(0, 5).map((color) => ({ color, most: mostInk(color, { bg: stage.bg, text, muted }) }));
  const at = (place: number) => chance(scene.seed, place);
  const root = `${styles.root}${still ? ` ${styles.still}` : ""}`;

  if (kind === "embers") {
    return (
      <div className={root} aria-hidden>
        {Array.from({ length: Math.round(18 + size * 50) }, (_, index) => {
          const { color, most } = shades[index % shades.length];
          const time = 16 + at(index + 100) * 18;
          const style = {
            left: `${(at(index) * 100).toFixed(1)}%`,
            width: `${(0.7 + at(index + 200) ** 2 * 2.6).toFixed(2)}cqmax`,
            "--color": color,
            "--ink": Math.min(0.9, most * 2.2 * strength).toFixed(3),
            "--sway": `${((at(index + 300) - 0.5) * 16).toFixed(1)}cqw`,
            animationDuration: `${time.toFixed(1)}s`,
            // Part of the way already, so the page never starts empty.
            animationDelay: `-${(at(index + 400) * time).toFixed(1)}s`,
          } as CSSProperties;
          return <i key={index} className={styles.ember} style={style} />;
        })}
      </div>
    );
  }

  const count = Math.max(4, shades.length);
  return (
    <div className={root} aria-hidden>
      {Array.from({ length: count }, (_, index) => {
        const { color, most } = shades[index % shades.length];
        const wide = 58 + size * 50;
        // Three can lie on top of each other without passing what the text can take.
        const ink = (1 - Math.cbrt(1 - most)) * 1.9 * strength;
        const time = 34 + at(index + 100) * 22;
        const style = {
          width: `${wide}cqmax`,
          left: `calc(${((index + 0.2 + at(index) * 0.6) / count) * 100}cqw - ${wide / 2}cqmax)`,
          top: `calc(${(at(index + 200) * 100).toFixed(1)}cqh - ${wide / 2}cqmax)`,
          "--color": color,
          "--ink": Math.min(most, ink).toFixed(3),
          animationDuration: `${time.toFixed(1)}s`,
          animationDelay: `-${(at(index + 300) * time).toFixed(1)}s`,
        } as CSSProperties;
        return <i key={index} className={`${styles.pool} ${PATHS[index % PATHS.length]}`} style={style} />;
      })}
    </div>
  );
});
