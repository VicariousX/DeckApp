import { Button } from "../Button";
import styles from "./Proxy.module.css";

export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.seg} role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <Button key={id} kind="choice" aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </Button>
      ))}
    </div>
  );
}
