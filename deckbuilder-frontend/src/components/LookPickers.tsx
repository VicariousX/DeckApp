import { BACKGROUNDS, type BackgroundId } from "../theme/background";
import { SITE_STYLES, styleById } from "../theme/buttons";
import { litStage } from "../theme/cast";
import { onPage } from "../theme/simple";
import { LAMP_TINTS, STAGES } from "../theme/stages";
import { useTheme } from "../theme/ThemeProvider";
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

/** One choice for the shape of the whole site. Each tile is a small page drawn in that style. */
export function StylePicker() {
  const { style, corners, buttonTypes, setStyle } = useTheme();
  const own = styleById(style);
  // Once a corner or a button is changed, no style is on. Tapping one again brings it back whole.
  const untouched = corners === own.corners && JSON.stringify(buttonTypes) === JSON.stringify(own.buttons);
  return (
    <div className={styles.stack}>
      <div className={styles.looks} role="group" aria-label="Style">
        {SITE_STYLES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            className={styles.tile}
            aria-pressed={untouched && style === item.id}
            onClick={() => setStyle(item.id)}
          >
            <span
              className={styles.page}
              data-style={item.id}
              data-corners={item.corners}
              data-look-main={item.buttons.main.look}
              data-look-action={item.buttons.action.look}
              aria-hidden
            >
              <span className={styles.panel}>
                <span className={styles.field} />
                <span className={styles.pair}>
                  <span className={styles.sampleMain}>Save</span>
                  <span className={styles.sampleAction}>Edit</span>
                </span>
              </span>
            </span>
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.hint}>
        {untouched ? own.hint : `Your own mix, started from ${own.label}. Tap a style to go back to it.`} It changes panels, cards,
        fields and buttons together. The colors come from your theme.
      </p>
    </div>
  );
}
