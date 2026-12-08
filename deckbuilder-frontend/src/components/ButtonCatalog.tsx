import {
  BUTTON_BLENDS,
  BUTTON_FORMS,
  BUTTON_HOVERS,
  BUTTON_TEMPOS,
  driftSeconds,
  type ButtonBlend,
  type ButtonForm,
  type ButtonHover,
  type ButtonLook,
  type ButtonTempo,
} from "../theme/buttons";
import styles from "./ButtonCatalog.module.css";

function OptionRow<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { id: T; label: string; hint: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const current = items.find((item) => item.id === value);
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        <span>{label}</span>
        <p>{current?.hint}</p>
      </div>
      <div className={styles.list} role="listbox" aria-label={label}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            role="option"
            aria-selected={item.id === value}
            className={item.id === value ? styles.on : undefined}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ButtonCatalog({
  look,
  onChange,
}: {
  look: ButtonLook;
  onChange: (look: ButtonLook) => void;
}) {
  const seconds = driftSeconds(look.speed);
  return (
    <section className={styles.catalog}>
      <div className={styles.head}>
        <h2>Buttons</h2>
        <div className={styles.preview}>
          <button type="button">Save</button>
          <button type="button">Cancel</button>
          <button type="button">Open</button>
        </div>
      </div>
      <OptionRow
        label="Fill"
        items={BUTTON_BLENDS}
        value={look.blend}
        onChange={(blend: ButtonBlend) => onChange({ ...look, blend })}
      />
      <OptionRow
        label="Shape"
        items={BUTTON_FORMS}
        value={look.form}
        onChange={(form: ButtonForm) => onChange({ ...look, form })}
      />
      <OptionRow
        label="Look"
        items={BUTTON_HOVERS}
        value={look.hover}
        onChange={(hover: ButtonHover) => onChange({ ...look, hover })}
      />
      <OptionRow
        label="Over time"
        items={BUTTON_TEMPOS}
        value={look.tempo}
        onChange={(tempo: ButtonTempo) => onChange({ ...look, tempo })}
      />
      {look.tempo === "drift" && (
        <label className={styles.speed}>
          <span>
            Speed
            <b>{seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s</b>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={look.speed}
            aria-label="Drift speed"
            aria-valuetext={`${seconds.toFixed(1)} seconds`}
            onChange={(event) => onChange({ ...look, speed: Number(event.target.value) })}
          />
        </label>
      )}
    </section>
  );
}
