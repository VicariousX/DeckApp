import { useEffect, useRef, type CanvasHTMLAttributes } from "react";
import { CARD_H, CARD_W } from "../../lib/overlayTemplates";
import { drawProxy, type ProxyDesign } from "../../lib/proxyRender";
import styles from "./Proxy.module.css";

/** A live drawing of a proxy. `wait` holds small copies back while someone is still typing or dragging. */
export function ProxyCanvas({
  design,
  wait = 0,
  className,
  ...props
}: { design: ProxyDesign; wait?: number } & CanvasHTMLAttributes<HTMLCanvasElement>) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const draw = () => {
      if (ref.current) void drawProxy(ref.current, design);
    };
    if (!wait) {
      draw();
      return;
    }
    const timer = window.setTimeout(draw, wait);
    return () => window.clearTimeout(timer);
  }, [design, wait]);

  return (
    <canvas ref={ref} width={CARD_W} height={CARD_H} className={[styles.canvas, className].filter(Boolean).join(" ")} {...props} />
  );
}
