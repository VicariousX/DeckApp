import { useContext } from "react";
import { MapOverviewContext } from "../layout/RouteStage";
import { useTheme } from "../theme/ThemeProvider";
import { StageControl } from "./StageControl";
import { ColorStack } from "./ColorStack";
import { SkyPlotter } from "./SkyPlotter";
import { ThemeCatalog } from "./ThemeCatalog";
import styles from "./ThemesPanel.module.css";

export function ThemesPanel() {
  const { theme, setTheme, mode, setMode, stage, setStage, unlocked } = useTheme();
  const map = useContext(MapOverviewContext);

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>
          Standard runs from Night to Paper. Aim and distance place a color.
          Scale is its thickness. Presence is how it blends into the next color,
          or into the page. Ground stays on the top or bottom and pulls toward
          that point.
        </p>
      </header>

      <div className={styles.modes} role="group" aria-label="Lighting">
        <button
          type="button"
          className={mode === "standard" ? styles.modeOn : undefined}
          aria-pressed={mode === "standard"}
          onClick={() => setMode("standard")}
        >
          Standard
        </button>
        <button
          type="button"
          className={mode === "sky" ? styles.modeOn : undefined}
          aria-pressed={mode === "sky"}
          onClick={() => setMode("sky")}
        >
          Image-Map
        </button>
      </div>

      <StageControl stage={stage} onChange={setStage} />

      {mode === "sky" && (
        <button type="button" className={styles.sky} onClick={map.openOverview}>
          <img src="/map-sky-desktop.jpg?v=pair" alt="" />
          <span>Open the map</span>
        </button>
      )}

      <ColorStack />

      <ThemeCatalog theme={theme} unlocked={unlocked} onSelect={setTheme} />

      {mode === "sky" && <SkyPlotter />}
    </div>
  );
}
