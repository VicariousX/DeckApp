import type { ReactNode } from "react";
import { PLAIN_SLOTS, COLOR_SLOTS } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./ColorRow.module.css";

/** Pick one of the theme's colors for one part. `word` adds choices that aren't a color, such as Plain. */
export function ColorRow<T extends string | undefined>({
  label,
  before,
  after,
  value,
  onPick,
}: {
  label: string;
  before?: { id: T; label: string };
  after?: { id: T; label: string };
  value: T | number;
  onPick: (value: T | number) => void;
}) {
  const { activeColors: colors } = useTheme();
  const chosen = typeof value === "number" ? Math.min(value, colors.length - 1) : value;
  const word = (item: { id: T; label: string } | undefined): ReactNode =>
    item && (
      <button type="button" data-choice className={styles.word} aria-pressed={chosen === item.id} onClick={() => onPick(item.id)}>
        {item.label}
      </button>
    );
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <div className={styles.colors} role="group" aria-label={label}>
        {word(before)}
        {colors.map((color, index) => (
          <button
            key={index}
            type="button"
            data-choice
            className={styles.swatch}
            style={{ background: color }}
            aria-label={`Color ${index + 1}`}
            aria-pressed={chosen === index}
            onClick={() => onPick(index)}
          />
        ))}
        {word(after)}
      </div>
    </div>
  );
}

/** One of the parts outside the buttons: the two halves of the name, the bar, or links. */
export function SlotRow({ slot }: { slot: (typeof COLOR_SLOTS)[number]["id"] }) {
  const { activeColors, simpleSlots, setSimpleSlot } = useTheme();
  const index = COLOR_SLOTS.findIndex((item) => item.id === slot);
  const plain = index < PLAIN_SLOTS;
  return (
    <ColorRow<"standard" | "active">
      label={COLOR_SLOTS[index].label}
      before={plain ? { id: "standard", label: "Plain" } : undefined}
      after={plain && activeColors.length > 1 ? { id: "active", label: "Live" } : undefined}
      value={simpleSlots[index]}
      onPick={(choice) => setSimpleSlot(index, choice)}
    />
  );
}
