import { useTheme } from "../theme/ThemeProvider";
import { MAX_LAYERS, OPACITY_STOPS, PAINT_STYLES, type OpacityStop, type PaintStyle } from "../theme/paint";
import styles from "./ColorStack.module.css";

export function ColorStack() {
  const { paints, setPaintStyle, setPaintWeight, setPaintOpacity, setAllStyle, setAllWeight, movePaint, unlockedStyles } =
    useTheme();
  const used = paints.reduce((total, paint) => total + paint.weight, 0);
  const sharedStyle = paints.every((paint) => paint.style === paints[0]?.style) ? paints[0]?.style : "";
  const sharedWeight = paints.every((paint) => paint.weight === paints[0]?.weight) ? paints[0]?.weight : 0;

  function startDrag(index: number, event: React.PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = { current: index };
    const list = event.currentTarget.closest("[data-stack]");
    const move = (ev: PointerEvent) => {
      if (!list) return;
      const rows = [...list.querySelectorAll<HTMLElement>("[data-paint]")];
      let target = rows.length - 1;
      for (let item = 0; item < rows.length; item += 1) {
        const rect = rows[item].getBoundingClientRect();
        if (ev.clientY < rect.top + rect.height / 2) {
          target = item;
          break;
        }
      }
      if (target !== from.current) {
        movePaint(from.current, target);
        from.current = target;
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <section className={styles.stack} data-stack>
      <div className={styles.head}>
        <h2>Colors</h2>
        <span>
          {used} of {MAX_LAYERS}
        </span>
      </div>
      <div className={styles.all}>
        <span>All</span>
        <select
          aria-label="Set every style"
          value={sharedStyle}
          onChange={(event) => setAllStyle(event.target.value as PaintStyle)}
        >
          {!sharedStyle && <option value="">Mixed</option>}
          {PAINT_STYLES.filter((style) => unlockedStyles.includes(style.id)).map((style) => (
            <option key={style.id} value={style.id}>
              {style.label}
            </option>
          ))}
        </select>
        <div className={styles.segments} role="group" aria-label="Set every weight">
          {[1, 2, 3, 4, 5].map((step) => (
            <button
              key={step}
              type="button"
              disabled={paints.length * step > MAX_LAYERS}
              className={sharedWeight === step ? styles.on : undefined}
              aria-pressed={sharedWeight === step}
              onClick={() => setAllWeight(step)}
            >
              {step}
            </button>
          ))}
        </div>
      </div>
      {paints.map((paint, index) => {
        const others = used - paint.weight;
        const max = Math.max(1, MAX_LAYERS - others);
        return (
          <article key={paint.color} className={styles.row} data-paint>
            <button
              type="button"
              className={styles.handle}
              aria-label={index === 0 ? "Front color. Drag to reorder." : "Drag to reorder."}
              onPointerDown={(event) => startDrag(index, event)}
            >
              <i style={{ background: paint.color }} />
            </button>
            <div className={styles.body}>
              {index === 0 && <span className={styles.front}>Front</span>}
              <div className={styles.line}>
                <select
                  aria-label="Style"
                  value={paint.style}
                  onChange={(event) => setPaintStyle(index, event.target.value as PaintStyle)}
                >
                  {PAINT_STYLES.filter((style) => unlockedStyles.includes(style.id)).map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.segments} role="group" aria-label="Weight">
                {[1, 2, 3, 4, 5].map((step) => (
                  <button
                    key={step}
                    type="button"
                    disabled={step > max}
                    className={paint.weight === step ? styles.on : undefined}
                    aria-pressed={paint.weight === step}
                    onClick={() => setPaintWeight(index, step)}
                  >
                    {step}
                  </button>
                ))}
              </div>
              <div className={styles.opacity} role="group" aria-label="Opacity">
                {OPACITY_STOPS.map((stop) => (
                  <button
                    key={stop.id}
                    type="button"
                    className={paint.opacity === stop.id ? styles.on : undefined}
                    aria-pressed={paint.opacity === stop.id}
                    onClick={() => setPaintOpacity(index, stop.id as OpacityStop)}
                  >
                    {stop.label}
                  </button>
                ))}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
