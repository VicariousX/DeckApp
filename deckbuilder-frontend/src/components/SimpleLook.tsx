import { StageControl } from "./StageControl";
import { SIMPLE_DESIGNS, type SimpleDesign, type SimpleMotion } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./SimpleLook.module.css";

export function SimpleLook() {
  const { stage, setStage, lampTint, setLampTint, simpleDesign, setSimpleDesign, simpleMotion, setSimpleMotion } = useTheme();
  const hint = SIMPLE_DESIGNS.find((item) => item.id === simpleDesign)?.hint;
  return (
    <div className={styles.look}>
      <StageControl stage={stage} onChange={setStage} lamp={lampTint} onLamp={setLampTint} />
      <div className={styles.row} role="group" aria-label="Design">
        {SIMPLE_DESIGNS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-chrome=""
            className={simpleDesign === item.id ? styles.on : undefined}
            aria-pressed={simpleDesign === item.id}
            onClick={() => setSimpleDesign(item.id as SimpleDesign)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>{hint}</p>
      <div className={styles.row} role="group" aria-label="Button motion">
        {([
          ["static", "Static"],
          ["alive", "Alive"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-chrome=""
            className={simpleMotion === id ? styles.on : undefined}
            aria-pressed={simpleMotion === id}
            onClick={() => setSimpleMotion(id as SimpleMotion)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>
        {simpleMotion === "alive"
          ? "Buttons drift through the theme colors while the pointer is on them."
          : "Buttons hold one solid color."}
      </p>
    </div>
  );
}
