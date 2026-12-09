import { StageControl } from "./StageControl";
import { SIMPLE_DESIGNS, SIMPLE_SLOTS, type SimpleDesign } from "../theme/simple";
import { themeById } from "../theme/themes";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./SimpleLook.module.css";

export function SimpleLook() {
  const {
    theme,
    stage,
    setStage,
    lampTint,
    setLampTint,
    simpleDesign,
    setSimpleDesign,
    simpleMotion,
    setSimpleMotion,
    simpleSlots,
    setSimpleSlot,
  } = useTheme();
  const colors = themeById(theme).colors;
  const hint = SIMPLE_DESIGNS.find((item) => item.id === simpleDesign)?.hint;
  const active = simpleMotion === "active";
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
      <div className={styles.slots}>
        {SIMPLE_SLOTS.map((slot, index) => {
          const selected = Math.min(simpleSlots[index] ?? 0, Math.max(0, colors.length - 1));
          return (
          <div key={slot.id} className={styles.slot}>
            <span>{slot.label}</span>
            <div className={styles.swatches} role="listbox" aria-label={`${slot.label} color`}>
              {colors.map((color, colorIndex) => (
                <button
                  key={`${slot.id}-${colorIndex}`}
                  type="button"
                  data-chrome=""
                  className={selected === colorIndex ? styles.swatchOn : styles.swatch}
                  style={{ background: color }}
                  aria-selected={selected === colorIndex}
                  aria-label={`${slot.label} uses color ${colorIndex + 1}`}
                  onClick={() => setSimpleSlot(index, colorIndex)}
                />
              ))}
            </div>
          </div>
          );
        })}
      </div>
      <div className={styles.row} role="group" aria-label="Hover">
        <button
          type="button"
          data-chrome=""
          className={active ? styles.on : undefined}
          aria-pressed={active}
          onClick={() => setSimpleMotion(active ? "static" : "active")}
        >
          Active
        </button>
      </div>
      <p className={styles.hint}>
        {active
          ? "Hover drifts through all five slots."
          : "Hover uses the Hover color. Turn Active on to drift through all five."}
      </p>
    </div>
  );
}
