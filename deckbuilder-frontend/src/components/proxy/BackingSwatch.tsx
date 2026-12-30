import { useEffect, useRef } from "react";
import { drawBacking, type BackingStyle } from "../../lib/textBacking";
import styles from "./Proxy.module.css";

const W = 168, H = 72;
const WORDS = { x: 40, y: 22, w: 88, h: 28 };

/** A small sample of what a choice puts behind words. */
export function BackingSwatch({ kind }: { kind: "none" | "panel" | BackingStyle }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let stale = false;
    async function draw(on: CanvasRenderingContext2D) {
      const own = document.createElement("canvas");
      own.width = W;
      own.height = H;
      const ctx = own.getContext("2d")!;
      const sky = ctx.createLinearGradient(0, 0, W, H);
      sky.addColorStop(0, "#7fa3b8");
      sky.addColorStop(1, "#c9a27a");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      if (kind === "panel") {
        ctx.fillStyle = "rgba(12,12,18,0.75)";
        ctx.beginPath();
        ctx.roundRect(22, 12, W - 44, H - 24, 8);
        ctx.fill();
      } else if (kind !== "none") {
        const room = kind === "band" ? { x: 0, y: 26, w: W, h: 20 } : { x: WORDS.x - 10, y: WORDS.y - 5, w: WORDS.w + 20, h: WORDS.h + 10 };
        await drawBacking(ctx, kind, [room], { color: [12, 12, 18], opacity: 0.88, row: 40, seed: 3 }, { w: W, h: H });
      }
      ctx.fillStyle = "#fff";
      ctx.font = "26px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Words", W / 2, H / 2 + 1);
      if (!stale) on.drawImage(own, 0, 0);
    }
    void draw(ctx);
    return () => {
      stale = true;
    };
  }, [kind]);

  return <canvas ref={canvas} width={W} height={H} className={styles.swatch} aria-hidden />;
}
