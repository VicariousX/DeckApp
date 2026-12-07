import { useContext } from "react";
import { MapOverviewContext } from "../layout/RouteStage";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { useAuth } from "../auth/AuthProvider";
import { useTheme, type AppMode } from "../theme/ThemeProvider";
import { StageControl } from "./StageControl";
import { MID_STYLES } from "../theme/midground";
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
  const { theme, setTheme, mode, setMode, stage, setStage, mids, setMid, unlocked, unlockedMids } = useTheme();
  const map = useContext(MapOverviewContext);

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Themes</h1>
        <p className={styles.note}>
          Night through Paper are fixed stages. A theme colors the layers between
          the background and the page. Arcane, Wash, Echo, and Grain start unlocked.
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

      {mode === "traditional" && <StageControl stage={stage} onChange={setStage} />}

      {mode === "sky" && (
        <button type="button" className={styles.sky} onClick={map.openOverview}>
          <img src="/map-sky-desktop.jpg?v=pair" alt="" />
          <span>Open the map</span>
        </button>
      )}

      <section className={styles.layers}>
        <h2 className={styles.layerTitle}>Midgrounds</h2>
        {mids.map((style, slot) => (
          <label key={slot} className={styles.layer}>
            <span>Layer {slot + 1}</span>
            <select
              value={style}
              onChange={(event) => setMid(slot, event.target.value as typeof style)}
            >
              {MID_STYLES.filter((item) => unlockedMids.includes(item.id)).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </section>

      <ThemeCatalog theme={theme} unlocked={unlocked} onSelect={setTheme} />

      {mode === "sky" && isProxyAdmin(user) && <SkyPlotter />}
    </div>
  );
}
