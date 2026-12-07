import {
  BUTTON_BLENDS,
  BUTTON_FORMS,
  BUTTON_MOTIONS,
  type ButtonBlend,
  type ButtonForm,
  type ButtonLook,
  type ButtonMotion,
} from "../theme/buttons";
import styles from "./ButtonCatalog.module.css";

function Choices<T extends string>({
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
  return (
    <div className={styles.group}>
      <span>{label}</span>
      <div className={styles.list} role="listbox" aria-label={label}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            role="option"
            aria-selected={item.id === value}
            title={item.hint}
            className={item.id === value ? styles.on : undefined}
            onClick={() => onChange(item.id)}
          >
            <b>{item.label}</b>
            <small>{item.hint}</small>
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
  return (
    <section className={styles.catalog}>
      <div className={styles.head}>
        <h2>Buttons</h2>
        <div className={styles.preview} aria-hidden>
          <button type="button">Save</button>
          <button type="button">Cancel</button>
          <button type="button">Open</button>
        </div>
      </div>
      <Choices
        label="Blend"
        items={BUTTON_BLENDS}
        value={look.blend}
        onChange={(blend: ButtonBlend) => onChange({ ...look, blend })}
      />
      <Choices
        label="Form"
        items={BUTTON_FORMS}
        value={look.form}
        onChange={(form: ButtonForm) => onChange({ ...look, form })}
      />
      <Choices
        label="Motion"
        items={BUTTON_MOTIONS}
        value={look.motion}
        onChange={(motion: ButtonMotion) => onChange({ ...look, motion })}
      />
    </section>
  );
}
