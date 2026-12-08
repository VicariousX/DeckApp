import { LAMP_TINTS, STAGES, type LampTintId } from "../theme/stages";
import styles from "./StageControl.module.css";

export function StageControl({
  stage,
  onChange,
  lamp,
  onLamp,
}: {
  stage: number;
  onChange: (stage: number) => void;
  lamp: LampTintId;
  onLamp: (tint: LampTintId) => void;
}) {
  const current = STAGES[stage];
  return (
    <div className={styles.wrap}>
      <input
        type="range"
        min={0}
        max={STAGES.length - 1}
        step={1}
        value={stage}
        aria-label="Light stage"
        aria-valuetext={current?.label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className={styles.stops}>
        {STAGES.map((item, index) => (
          <button
            key={item.id}
            type="button"
            data-chrome
            className={index === stage ? styles.on : undefined}
            onClick={() => onChange(index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {current?.id === "lamp" && (
        <div className={styles.tints} role="listbox" aria-label="Lamp color">
          {LAMP_TINTS.map((tint) => (
            <button
              key={tint.id}
              type="button"
              data-chrome
              role="option"
              aria-selected={lamp === tint.id}
              className={lamp === tint.id ? styles.tintOn : undefined}
              onClick={() => onLamp(tint.id)}
            >
              <i style={{ background: tint.colors.bg }} />
              {tint.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}