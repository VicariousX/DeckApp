import { useTheme } from "../theme/ThemeProvider";
import {
  STYLE_GROUPS,
  PAINT_STYLES,
  compassLabel,
  styleMeta,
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

function Scale({
  label,
  min,
  max,
  value,
  text,
  disabled,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  text: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className={disabled ? `${styles.control} ${styles.locked}` : styles.control}>
      <span>
        {label}
        <b>{text}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function ColorStack() {
  const {
    paints,
    setPaintStyle,
    setPaintWeight,
    setPaintLength,
    setPaintOpacity,
    setPaintAim,
    setPaintReach,
    setAllStyle,
    setAllWeight,
    setAllLength,
    setAllReach,
    setAllOpacity,
    movePaint,
    unlockedStyles,
    balanced,
    setBalanced,
    rotation,
    setRotation,
    peek,
    setPeek,
  } = useTheme();
  const sharedStyle = paints.every((paint) => paint.style === paints[0]?.style) ? paints[0]?.style ?? "" : "";
  const sharedDistance = paints.every((paint) => paint.reach === paints[0]?.reach) ? paints[0]?.reach : undefined;
  const sharedScale = paints.every((paint) => paint.weight === paints[0]?.weight) ? paints[0]?.weight : undefined;
  const sharedLength = paints.every((paint) => (paint.length ?? 100) === (paints[0]?.length ?? 100))
    ? paints[0]?.length ?? 100
    : undefined;
  const sharedOpacity = paints.every((paint) => paint.opacity === paints[0]?.opacity) ? paints[0]?.opacity : undefined;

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
        <button
          type="button"
          className={peek ? styles.peekOn : styles.peek}
          data-chrome
          aria-pressed={peek}
          onClick={() => setPeek(!peek)}
        >
          Peek
        </button>
      </div>
      <div className={styles.all}>
        <span>All</span>
        <StyleSelect value={sharedStyle} unlocked={unlockedStyles} label="Set every style" onChange={setAllStyle} />
      </div>
      <details className={styles.fine}>
        <summary>Adjust all colors</summary>
      <Scale
        label="Distance"
        min={0}
        max={100}
        value={sharedDistance ?? 40}
        text={sharedDistance === undefined ? "Mixed" : String(sharedDistance)}
        onChange={setAllReach}
      />
      <Scale
        label="Width"
        min={0}
        max={100}
        value={sharedScale ?? 48}
        text={sharedScale === undefined ? "Mixed" : String(sharedScale)}
        onChange={setAllWeight}
      />
      <Scale
        label="Length"
        min={0}
        max={100}
        value={sharedLength ?? 100}
        text={sharedLength === undefined ? "Mixed" : String(sharedLength)}
        onChange={setAllLength}
      />
      <Scale
        label="Presence"
        min={0}
        max={100}
        value={sharedOpacity ?? 50}
        text={sharedOpacity === undefined ? "Mixed" : String(sharedOpacity)}
        onChange={setAllOpacity}
      />
      </details>
      <div className={styles.balance}>
        <button
          type="button"
          className={balanced ? styles.peekOn : styles.peek}
          data-chrome
          aria-pressed={balanced}
          onClick={() => setBalanced(!balanced)}
        >
          {balanced ? "Balanced" : "Balance"}
        </button>
        <Scale
          label="Rotation"
          min={0}
          max={359}
          value={rotation}
          text={`${compassLabel(rotation)} ${Math.round(rotation)}°`}
          onChange={setRotation}
        />
      </div>
      {paints.map((paint, index) => {
        const meta = styleMeta(paint.style);
        const aim = paint.aim ?? (index * 45) % 360;
        const distance = paint.reach ?? 40;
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
              <details className={styles.fine}>
                <summary>Position, size and strength</summary>
              <Scale
                label="Aim"
                min={0}
                max={359}
                value={aim}
                text={`${compassLabel(aim)} ${Math.round(aim)}°`}
                disabled={balanced}
                onChange={(value) => setPaintAim(index, value)}
              />
              <Scale
                label="Distance"
                min={0}
                max={100}
                value={distance}
                text={String(distance)}
                onChange={(value) => setPaintReach(index, value)}
              />
              <Scale
                label="Width"
                min={0}
                max={100}
                value={paint.weight}
                text={String(paint.weight)}
                onChange={(value) => setPaintWeight(index, value)}
              />
              <Scale
                label="Length"
                min={0}
                max={100}
                value={paint.length ?? 100}
                text={String(paint.length ?? 100)}
                onChange={(value) => setPaintLength(index, value)}
              />
              <Scale
                label="Presence"
                min={0}
                max={100}
                value={paint.opacity}
                text={String(paint.opacity)}
                onChange={(value) => setPaintOpacity(index, value)}
              />
              </details>
            </div>
          </article>
        );
      })}
    </section>
  );
}
