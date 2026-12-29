import { BACKGROUNDS, type BackgroundId } from "../theme/background";
import { PANEL_EFFECTS, SHAPES } from "../theme/buttons";
import { litStage } from "../theme/cast";
import { onPage } from "../theme/simple";
import { LAMP_TINTS, STAGES } from "../theme/stages";
import { useTheme } from "../theme/ThemeProvider";
import { AnyOf } from "./ButtonPicker";
import { LiveScene } from "./LiveScene";
import { StudioScene } from "./StudioScene";
import styles from "./LookPickers.module.css";

export function LightPicker() {
  const { stage, setStage, lampTint, setLampTint } = useTheme();
  return (
    <div className={styles.stack}>
      <div className={styles.lights} role="group" aria-label="Light">
        {STAGES.map((item, index) => {
          const { bg, text, borderStrong } = litStage(index, lampTint);
          return (
            <button
              key={item.id}
              type="button"
              data-choice
              className={styles.light}
              style={{ background: bg, color: text, borderColor: borderStrong }}
              aria-pressed={index === stage}
              onClick={() => setStage(index)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {STAGES[stage]?.id === "lamp" && (
        <div className={styles.tints} role="group" aria-label="Lamp color">
          {LAMP_TINTS.map((tint) => (
            <button key={tint.id} type="button" data-choice className={styles.tint} aria-pressed={lampTint === tint.id} onClick={() => setLampTint(tint.id)}>
              <i style={{ background: tint.colors.bg }} />
              {tint.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The tile that is on. With the page left untinted, nothing shows behind it. */
export function useBackground(): BackgroundId {
  const { backdrop, scene, mode, themeScope } = useTheme();
  if (mode === "sky") return "map";
  if (!onPage(themeScope)) return "plain";
  return backdrop === "scene" ? scene.style : backdrop;
}

export function BackgroundPicker() {
  const { scene, setBackground, activeColors, stage, lampTint } = useTheme();
  const current = useBackground();
  const lit = litStage(stage, lampTint, activeColors);

  function sample(id: BackgroundId) {
    if (id === "plain") return null;
    if (id === "map") return <img src="/map-sky-mobile.jpg?v=pair" alt="" loading="lazy" />;
    const full = { ...scene, strength: 100 };
    if (id === "flow" || id === "embers") return <LiveScene kind={id} scene={full} colors={activeColors} stage={lit} still />;
    return <StudioScene scene={{ ...full, style: id }} colors={activeColors} stage={lit} />;
  }

  return (
    <div className={styles.backgrounds} role="group" aria-label="Background">
      {BACKGROUNDS.map((item) => (
        <button key={item.id} type="button" data-choice className={styles.tile} aria-pressed={current === item.id} onClick={() => setBackground(item.id)}>
          <span className={styles.sample} style={{ background: lit.bg }}>
            {sample(item.id)}
          </span>
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** The corners of the whole site, and what its panels have around them. */
export function ShapePicker() {
  const { shape, setShape, panels, setPanels } = useTheme();
  return (
    <div className={styles.stack}>
      <div className={styles.looks} role="group" aria-label="Shape">
        {SHAPES.map((item) => (
          <button key={item.id} type="button" data-choice className={styles.tile} aria-pressed={shape === item.id} onClick={() => setShape(item.id)}>
            <span className={styles.page} data-shape={item.id} aria-hidden>
              <span className={styles.panel}>
                <span className={styles.field} />
                <span className={styles.pair}>
                  <span className={`btn-main ${styles.sampleButton}`}>Save</span>
                  <span className={`btn-action ${styles.sampleButton}`}>Edit</span>
                </span>
              </span>
            </span>
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>{SHAPES.find((item) => item.id === shape)?.hint} It shapes panels, fields and buttons on every page.</p>
      <AnyOf label="Panels" items={PANEL_EFFECTS} value={panels} onPick={setPanels} />
    </div>
  );
}
