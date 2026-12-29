import { useContext, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { MapOverviewContext } from "../layout/RouteStage";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { BACKGROUNDS } from "../theme/background";
import { onButtons, onPage, scopeOf } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import { SlotRow } from "./ColorRow";
import { useBackground } from "./LookPickers";
import { SkyPlotter } from "./SkyPlotter";
import styles from "./FineTune.module.css";

function Scale({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className={styles.scale}>
      <span>
        {label}
        <b>{value}</b>
      </span>
      <input type="range" min={0} max={100} value={value} aria-label={label} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={styles.switch}>
      <span>{label}</span>
      <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

/** The settings of the background that is on, right under the picker. */
export function BackgroundTuning() {
  const { scene, setScene } = useTheme();
  const map = useContext(MapOverviewContext);
  const background = useBackground();
  const size = BACKGROUNDS.find((item) => item.id === background)?.size;
  if (background === "map")
    return (
      <div className={styles.part}>
        <button type="button" className={styles.action} onClick={map.openOverview}>
          Open the map
        </button>
        <SkyPlotter />
      </div>
    );
  if (!size) return null;
  return (
    <div className={styles.scales}>
      <Scale label="Strength" value={scene.strength} onChange={(strength) => setScene({ ...scene, strength })} />
      <Scale label={size} value={scene.size} onChange={(next) => setScene({ ...scene, size: next })} />
    </div>
  );
}

/** What few people need: whether the theme's colors show at all. Closed until someone wants it. */
export function FineTune() {
  const { themeScope, setThemeScope, deckOverride, setDeckOverride, labelMode, setLabelMode } = useTheme();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [painted, tinted] = [onButtons(themeScope), onPage(themeScope)];

  return (
    <section className={styles.root}>
      <button type="button" className={styles.head} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          Fine-tune
          <small>Where the theme’s colors show</small>
        </span>
        <b>{open ? "Hide" : "Show"}</b>
      </button>
      {open && (
        <div className={styles.body}>
          <div className={styles.part}>
            <Switch label="On the bar and buttons" on={painted} onChange={(on) => setThemeScope(scopeOf(on, tinted))} />
            <Switch label="Behind the page" on={tinted} onChange={(on) => setThemeScope(scopeOf(painted, on))} />
            <Switch label="An open deck uses its own colors" on={deckOverride} onChange={setDeckOverride} />
            {painted && <SlotRow slot="hover" />}
          </div>
          {isProxyAdmin(user) && (
            <div className={styles.part}>
              <h3>Owner</h3>
              <Switch label="Label buttons" on={labelMode} onChange={setLabelMode} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
