import { useContext } from "react";
import { MapOverviewContext } from "../layout/RouteStage";
import { useAuth } from "../auth/AuthProvider";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { useTheme } from "../theme/ThemeProvider";
import { SimpleLook } from "./SimpleLook";
import { StageControl } from "./StageControl";
import { ColorStack } from "./ColorStack";
import { ButtonCatalog } from "./ButtonCatalog";
import { PresetList } from "./PresetList";
import { SkyPlotter } from "./SkyPlotter";
import { ThemeCatalog } from "./ThemeCatalog";
import styles from "./ThemesPanel.module.css";

export function ThemesPanel() {
  const { theme, setTheme, mode, setMode, stage, setStage, lampTint, setLampTint, unlocked, buttons, setButtons, labelMode, setLabelMode, simple, setSimple } = useTheme();
  const { user } = useAuth();
  const map = useContext(MapOverviewContext);

  return (
    <div className={styles.page} data-paint-controls>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>
          {simple
            ? "Simple keeps the light slider. Blank, Still, and Flow set the field. Five slots start from the theme, and you can point any theme color at Deck, App, the bar, the buttons, or hover."
            : "Standard runs from Night to Paper. Aim is a degree around the compass. Styles stay when you change colors. Peek fades the panels while you adjust, and you can turn that off."}
        </p>
      </header>

      <div className={styles.modes} role="group" aria-label="Theme mode">
        <button type="button" data-chrome className={simple ? styles.modeOn : undefined} aria-pressed={simple} onClick={() => setSimple(true)}>
          Simple
        </button>
        <button type="button" data-chrome className={!simple ? styles.modeOn : undefined} aria-pressed={!simple} onClick={() => setSimple(false)}>
          Studio
        </button>
      </div>

      {simple ? (
        <>
          <SimpleLook />
          <ThemeCatalog theme={theme} unlocked={unlocked} onSelect={setTheme} />
        </>
      ) : (
      <>
      <div className={styles.columns}>
        <div className={styles.main}>
          <div className={styles.modes} role="group" aria-label="Lighting">
            <button
              type="button"
              data-chrome
              className={mode === "standard" ? styles.modeOn : undefined}
              aria-pressed={mode === "standard"}
              onClick={() => setMode("standard")}
            >
              Standard
            </button>
            <button
              type="button"
              data-chrome
              className={mode === "sky" ? styles.modeOn : undefined}
              aria-pressed={mode === "sky"}
              onClick={() => setMode("sky")}
            >
              Image-Map
            </button>
          </div>

          <StageControl stage={stage} onChange={setStage} lamp={lampTint} onLamp={setLampTint} />

          {mode === "sky" && (
            <button type="button" className={styles.sky} onClick={map.openOverview}>
              <img src="/map-sky-desktop.jpg?v=pair" alt="" />
              <span>Open the map</span>
            </button>
          )}

          <ColorStack />
        </div>

        <div className={styles.side}>
          {isProxyAdmin(user) && (
            <button
              type="button"
              data-chrome=""
              className={labelMode ? styles.labelOn : styles.labelToggle}
              aria-pressed={labelMode}
              onClick={() => setLabelMode(!labelMode)}
            >
              {labelMode ? "Labeling buttons" : "Label buttons"}
            </button>
          )}
          <ButtonCatalog weights={buttons} onChange={setButtons} />
          <PresetList />
          <ThemeCatalog theme={theme} unlocked={unlocked} onSelect={setTheme} />
        </div>
      </div>

      {mode === "sky" && <SkyPlotter />}
      </>
      )}
    </div>
  );
}
