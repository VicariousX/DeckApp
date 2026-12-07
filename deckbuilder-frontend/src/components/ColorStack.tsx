import { useTheme } from "../theme/ThemeProvider";
import {
  COMPASS,
  DISTANCE_STOPS,
  OPACITY_STOPS,
  SCALE_STOPS,
  STYLE_GROUPS,
  PAINT_STYLES,
  styleMeta,
  type OpacityStop,
  type PaintStyle,
} from "../theme/paint";
import styles from "./ColorStack.module.css";

function StyleSelect({
  value,
  unlocked,
  label,
  onChange,
}: {
  value: string;
  unlocked: PaintStyle[];
  label: string;
  onChange: (style: PaintStyle) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as PaintStyle)}>
      {!value && <option value="">Mixed</option>}
      {STYLE_GROUPS.map((group) => {
        const items = PAINT_STYLES.filter((style) => style.group === group.id && unlocked.includes(style.id));
        if (!items.length) return null;
        return (
          <optgroup key={group.id} label={group.label}>
            {items.map((style) => (
              <option key={style.id} value={style.id}>
                {style.label}
              </option>
            ))}
          </optgroup>
        );
      })}
    </select>
  );
}

export function ColorStack() {
  const {
    paints,
    setPaintStyle,
    setPaintWeight,
    setPaintOpacity,
    setPaintAim,
    setPaintReach,
    setAllStyle,
    setAllWeight,
    setAllReach,
    movePaint,
    unlockedStyles,
  } = useTheme();
  const sharedStyle = paints.every((paint) => paint.style === paints[0]?.style) ? paints[0]?.style ?? "" : "";
  const sharedDistance = paints.every((paint) => paint.reach === paints[0]?.reach) ? paints[0]?.reach : undefined;
  const sharedScale = paints.every((paint) => paint.weight === paints[0]?.weight) ? paints[0]?.weight : undefined;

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
      </div>
      <div className={styles.all}>
        <span>All</span>
        <StyleSelect value={sharedStyle} unlocked={unlockedStyles} label="Set every style" onChange={setAllStyle} />
      </div>
      <div className={styles.control}>
        <span>Distance</span>
        <div className={styles.segments} role="group" aria-label="Set every distance">
          {DISTANCE_STOPS.map((label, step) => (
            <button
              key={label}
              type="button"
              className={sharedDistance === step ? styles.on : undefined}
              aria-pressed={sharedDistance === step}
              onClick={() => setAllReach(step)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.control}>
        <span>Scale</span>
        <div className={styles.segments} role="group" aria-label="Set every scale">
          {SCALE_STOPS.map((label, step) => (
            <button
              key={label}
              type="button"
              className={sharedScale === step + 1 ? styles.on : undefined}
              aria-pressed={sharedScale === step + 1}
              onClick={() => setAllWeight(step + 1)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {paints.map((paint, index) => {
        const meta = styleMeta(paint.style);
        const aim = paint.aim ?? index % COMPASS.length;
        const distance = paint.reach ?? Math.min(DISTANCE_STOPS.length - 1, 1 + (index % 3));
        return (
          <article key={paint.color} className={styles.row} data-paint>
            <button
              type="button"
              className={styles.handle}
              aria-label={index === 0 ? `${meta.order} color. Drag to reorder.` : "Drag to reorder."}
              onPointerDown={(event) => startDrag(index, event)}
            >
              <i style={{ background: paint.color }} />
            </button>
            <div className={styles.body}>
              {index === 0 && <span className={styles.front}>{meta.order}</span>}
              <StyleSelect
                value={paint.style}
                unlocked={unlockedStyles}
                label="Style"
                onChange={(style) => setPaintStyle(index, style)}
              />
              <div className={styles.control}>
                <span>Aim</span>
                <div className={styles.segments} role="group" aria-label="Aim">
                  {COMPASS.map((label, step) => (
                    <button
                      key={label}
                      type="button"
                      className={aim === step ? styles.on : undefined}
                      aria-pressed={aim === step}
                      onClick={() => setPaintAim(index, step)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.control}>
                <span>Distance</span>
                <div className={styles.segments} role="group" aria-label="Distance">
                  {DISTANCE_STOPS.map((label, step) => (
                    <button
                      key={label}
                      type="button"
                      className={distance === step ? styles.on : undefined}
                      aria-pressed={distance === step}
                      onClick={() => setPaintReach(index, step)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.control}>
                <span>Scale</span>
                <div className={styles.segments} role="group" aria-label="Scale">
                  {SCALE_STOPS.map((label, step) => (
                    <button
                      key={label}
                      type="button"
                      className={paint.weight === step + 1 ? styles.on : undefined}
                      aria-pressed={paint.weight === step + 1}
                      onClick={() => setPaintWeight(index, step + 1)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.control}>
                <span>Presence</span>
                <div className={styles.opacity} role="group" aria-label="Presence">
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
            </div>
          </article>
        );
      })}
    </section>
  );
}
