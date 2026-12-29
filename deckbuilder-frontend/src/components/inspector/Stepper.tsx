import { Button } from "../Button";
import { ToolNumber } from "../CardTools";
import { DownIcon, MinusIcon, PlusIcon, UpIcon } from "../ToolIcons";
import styles from "./Stepper.module.css";

/** A count or a drawer tier, changed by a step or by typing over the number. */
export function Stepper({ value, tier = false, where, disabled = false, onChange }: {
  value: number;
  /** A tier is a rank: up means a lower number, and it never goes under 1. */
  tier?: boolean;
  where: string;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  if (disabled) return <span className={styles.fixed} aria-label={`Copies in ${where}`}>{value}</span>;
  return (
    <span className={`btn-group ${styles.step}`}>
      <Button
        kind="icon"
        aria-label={tier ? `Tier up in ${where}` : `Take one out of ${where}`}
        disabled={tier && value <= 1}
        onClick={() => onChange(value - 1)}
      >
        {tier ? <UpIcon size={16} /> : <MinusIcon size={16} />}
      </Button>
      <ToolNumber
        value={value}
        min={tier ? 1 : 0}
        prefix={tier ? "T" : undefined}
        label={tier ? `Tier in ${where}` : `Copies in ${where}`}
        className={styles.number}
        onCommit={onChange}
      />
      <Button kind="icon" aria-label={tier ? `Tier down in ${where}` : `Add one to ${where}`} onClick={() => onChange(value + 1)}>
        {tier ? <DownIcon size={16} /> : <PlusIcon size={16} />}
      </Button>
    </span>
  );
}
