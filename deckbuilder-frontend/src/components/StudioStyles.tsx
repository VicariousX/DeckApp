import { litStage } from "../theme/cast";
import { SCENES, shuffled } from "../theme/scene";
import { useTheme } from "../theme/ThemeProvider";
import { StudioScene } from "./StudioScene";
import styles from "./StudioStyles.module.css";

function Scale({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className={styles.scale}>
      <span>
        {label}
        <b>{value}</b>
      </span>
      <input type="range" min={0} max={100} value={value} aria-label={label} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function StudioStyles() {
  const { scene, setScene, activeColors, stage, lampTint, peek, setPeek } = useTheme();
  const lit = litStage(stage, lampTint, activeColors);

  return (
    <section className={styles.root} aria-labelledby="studio-background">
      <h2 id="studio-background">Background</h2>
      <div className={styles.grid} role="group" aria-label="Background style">
        {SCENES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            className={styles.style}
            aria-pressed={scene.style === item.id}
            onClick={() => setScene({ ...scene, style: item.id })}
          >
            <span className={styles.sample} style={{ background: lit.bg }}>
              <StudioScene scene={{ ...scene, style: item.id, strength: 100 }} colors={activeColors} stage={lit} />
            </span>
            {item.label}
          </button>
        ))}
      </div>
      <Scale label="Strength" value={scene.strength} onChange={(strength) => setScene({ ...scene, strength })} />
      <Scale
        label={SCENES.find((item) => item.id === scene.style)?.size ?? "Size"}
        value={scene.size}
        onChange={(size) => setScene({ ...scene, size })}
      />
      <div className={styles.actions}>
        <button type="button" className="weight-support" data-choice onClick={() => setScene(shuffled(scene))}>
          Shuffle
        </button>
        <button type="button" className="weight-choice" data-choice aria-pressed={peek} onClick={() => setPeek(!peek)}>
          Peek while adjusting
        </button>
      </div>
    </section>
  );
}
