import {
  BUTTON_BLENDS,
  BUTTON_FORMS,
  BUTTON_MOTIONS,
  MOTION_GROUPS,
  motionSeconds,
  type ButtonBlend,
  type ButtonForm,
  type ButtonLook,
  type ButtonMotion,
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
  const timed = look.motion === "drift" || look.motion === "sweep" || look.motion === "pulse";
  const seconds = motionSeconds(look.motion, look.speed);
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
      <div className={styles.group}>
        <div className={styles.groupHead}>
          <span>Motion</span>
          <p>{BUTTON_MOTIONS.find((item) => item.id === look.motion)?.hint}</p>
        </div>
        <button
          type="button"
          data-choice
          className={look.motion === "app" ? `${styles.rest} ${styles.on}` : styles.rest}
          onClick={() => onChange({ ...look, motion: "app" })}
        >
          As built
        </button>
        {MOTION_GROUPS.map((group) => (
          <div key={group.id} className={styles.motion}>
            <span>{group.label}</span>
            <div className={styles.list} role="listbox" aria-label={group.label}>
              {BUTTON_MOTIONS.filter((item) => item.group === group.id).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-choice
                  role="option"
                  aria-selected={look.motion === item.id}
                  className={look.motion === item.id ? styles.on : undefined}
                  onClick={() => onChange({ ...look, motion: item.id as ButtonMotion })}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        {timed && (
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
      </div>
    </section>
  );
}
