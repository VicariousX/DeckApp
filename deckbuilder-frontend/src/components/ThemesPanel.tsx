import { useContext } from "react";
import { MapOverviewContext } from "../layout/RouteStage";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { useAuth } from "../auth/AuthProvider";
import { useTheme } from "../theme/ThemeProvider";
import { StageControl } from "./StageControl";
import { ColorStack } from "./ColorStack";
import { SkyPlotter } from "./SkyPlotter";
import { ThemeCatalog } from "./ThemeCatalog";
import styles from "./ThemesPanel.module.css";

export function ThemesPanel() {
  const { user } = useAuth();
  const { theme, setTheme, mode, setMode, stage, setStage, unlocked } = useTheme();
  const map = useContext(MapOverviewContext);

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>
          Lighting runs from Night to Paper. Each color in a theme paints its own
          layers. Drag a color to change what sits in front. Splotch, Bands, and
          Stripes start unlocked.
        </p>
      </header>

      <div className={styles.modes} role="group" aria-label="Lighting">
        <button
          type="button"
          className={mode === "lighting" ? styles.modeOn : undefined}
          aria-pressed={mode === "lighting"}
          onClick={() => setMode("lighting")}
        >
          Lighting
        </button>
        <button
          type="button"
          className={mode === "sky" ? styles.modeOn : undefined}
          aria-pressed={mode === "sky"}
          onClick={() => setMode("sky")}
        >
          Sky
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

      {mode === "sky" && isProxyAdmin(user) && <SkyPlotter />}
    </div>
  );
}
