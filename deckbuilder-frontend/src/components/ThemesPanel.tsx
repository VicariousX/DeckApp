import { useContext, useEffect } from "react";
import { MapOverviewContext } from "../layout/RouteStage";
import { useAuth } from "../auth/AuthProvider";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { useTheme } from "../theme/ThemeProvider";
import { SimpleLook, ThemeScopePill } from "./SimpleLook";
import { StageControl } from "./StageControl";
import { ColorStack } from "./ColorStack";
import { ButtonCatalog } from "./ButtonCatalog";
import { PresetList } from "./PresetList";
import { SkyPlotter } from "./SkyPlotter";
import { ThemeCatalog } from "./ThemeCatalog";
import styles from "./ThemesPanel.module.css";

export function ThemesPanel() {
  const { theme, setTheme, mode, setMode, stage, setStage, lampTint, setLampTint, unlocked, claimFrom, buttons, setButtons, labelMode, setLabelMode, simple, setSimple, themeScope, saveError } = useTheme();
  const { user } = useAuth();
  const map = useContext(MapOverviewContext);

  // Decks finished before themes could be earned, or while the check could not run, count from here.
  useEffect(() => {
    void claimFrom();
  }, [claimFrom]);

  return (
    <div className={styles.page} data-paint-controls>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>
          {simple
            ? "Simple is a curated look. The light slider, the field, and five slots are the controls. Borders, panels, links, fields, and focus follow those colors on their own."
            : "Studio starts from that same curated baseline when you pick a theme. From there you can tune each button, the paint, and the light without losing the palette."}
        </p>
        {saveError && (
          <p className={styles.note} role="status">
            Your changes are kept in this browser, but have not reached your account. This will try again.
          </p>
        )}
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
          <ThemeScopePill />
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

          {(themeScope === "background" || themeScope === "both") && <ColorStack />}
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
          {(themeScope === "buttons" || themeScope === "both") && <ButtonCatalog weights={buttons} onChange={setButtons} />}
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
