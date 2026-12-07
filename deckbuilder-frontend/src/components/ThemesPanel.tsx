import { useContext } from "react";
import { MapOverviewContext } from "../layout/RouteStage";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { useAuth } from "../auth/AuthProvider";
import { useTheme, type AppMode } from "../theme/ThemeProvider";
import { SkyPlotter } from "./SkyPlotter";
import { ThemeCatalog } from "./ThemeCatalog";
import styles from "./ThemesPanel.module.css";

const MODES: [AppMode, string][] = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["traditional", "Tune"],
  ["sky", "Sky"],
];

export function ThemesPanel() {
  const { user } = useAuth();
  const { theme, setTheme, mode, setMode, lift, setLift, unlocked } = useTheme();
  const map = useContext(MapOverviewContext);

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>
          The base is dark, light, or a tune between them. A theme only changes the accent.
          Arcane is unlocked. The rest open later.
        </p>
      </header>

      <div className={styles.modes} role="group" aria-label="Base">
        {MODES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={mode === id ? styles.modeOn : undefined}
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "traditional" && (
        <label className={styles.tune}>
          <span>Dark</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(lift * 100)}
            aria-label="Brightness"
            onChange={(event) => setLift(Number(event.target.value) / 100)}
          />
          <span>Light</span>
        </label>
      )}

      {mode === "sky" && (
        <button type="button" className={styles.sky} onClick={map.openOverview}>
          <img src="/map-sky-desktop.jpg?v=pair" alt="" />
          <span>Open the map</span>
        </button>
      )}

      <ThemeCatalog theme={theme} unlocked={unlocked} onSelect={setTheme} />

      {mode === "sky" && isProxyAdmin(user) && <SkyPlotter />}
    </div>
  );
}
