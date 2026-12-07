import { STAGES } from "../theme/stages";
import styles from "./StageControl.module.css";

export function StageControl({
  stage,
  onChange,
}: {
  stage: number;
  onChange: (stage: number) => void;
}) {
  return (
    <div className={styles.wrap}>
      <input
        type="range"
        min={0}
        max={STAGES.length - 1}
        step={1}
        value={stage}
        aria-label="Light stage"
        aria-valuetext={STAGES[stage]?.label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className={styles.stops}>
        {STAGES.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={index === stage ? styles.on : undefined}
            onClick={() => onChange(index)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
