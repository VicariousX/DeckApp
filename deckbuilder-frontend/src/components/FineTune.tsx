import { useContext, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { MapOverviewContext } from "../layout/RouteStage";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { BACKGROUNDS } from "../theme/background";
import { COLOR_SLOTS, onButtons, onPage, PLAIN_SLOTS, scopeOf, type SlotChoice } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import { ButtonCatalog } from "./ButtonCatalog";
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

function ColorRow({ index }: { index: number }) {
  const { activeColors: colors, simpleSlots, setSimpleSlot } = useTheme();
  const slot = COLOR_SLOTS[index];
  const choice = simpleSlots[index];
  const chosen = typeof choice === "number" ? Math.min(choice, colors.length - 1) : choice;
  const word = (id: SlotChoice, label: string) => (
    <button type="button" data-choice className={styles.word} aria-pressed={chosen === id} onClick={() => setSimpleSlot(index, id)}>
      {label}
    </button>
  );
  return (
    <div className={styles.row}>
      <span>{slot.label}</span>
      <div className={styles.colors} role="group" aria-label={`${slot.label} color`}>
        {index < PLAIN_SLOTS && word("standard", "Plain")}
        {colors.map((color, swatch) => (
          <button
            key={swatch}
            type="button"
            data-choice
            className={styles.swatch}
            style={{ background: color }}
            aria-label={`Color ${swatch + 1}`}
            aria-pressed={chosen === swatch}
            onClick={() => setSimpleSlot(index, swatch)}
          />
        ))}
        {colors.length > 1 && word("active", "Shifting")}
      </div>
    </div>
  );
}

/** Everything beyond the four choices on the Themes page. Closed until someone wants it. */
export function FineTune() {
  const { scene, setScene, themeScope, setThemeScope, deckOverride, setDeckOverride, ownButtons, setOwnButtons, customButtons, buttons, setButtons, labelMode, setLabelMode } = useTheme();
  const { user } = useAuth();
  const map = useContext(MapOverviewContext);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const background = useBackground();
  const size = BACKGROUNDS.find((item) => item.id === background)?.size;
  const [painted, tinted] = [onButtons(themeScope), onPage(themeScope)];

  return (
    <section className={styles.root}>
      <button type="button" className={styles.head} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          Fine-tune
          <small>Strength, colors for each part, single buttons</small>
        </span>
        <b>{open ? "Hide" : "Show"}</b>
      </button>
      {open && (
        <div className={styles.body}>
          {size && (
            <div className={styles.part}>
              <h3>Background</h3>
              <Scale label="Strength" value={scene.strength} onChange={(strength) => setScene({ ...scene, strength })} />
              <Scale label={size} value={scene.size} onChange={(next) => setScene({ ...scene, size: next })} />
            </div>
          )}
          {background === "map" && (
            <div className={styles.part}>
              <h3>Image-Map</h3>
              <button type="button" className={styles.action} onClick={map.openOverview}>
                Open the map
              </button>
              <SkyPlotter />
            </div>
          )}
          <div className={styles.part}>
            <h3>Where colors show</h3>
            <Switch label="Theme colors on the bar and buttons" on={painted} onChange={(on) => setThemeScope(scopeOf(on, tinted))} />
            <Switch label="Theme colors behind the page" on={tinted} onChange={(on) => setThemeScope(scopeOf(painted, on))} />
            <Switch label="An open deck uses its own colors" on={deckOverride} onChange={setDeckOverride} />
          </div>
          {painted && (
            <div className={styles.part}>
              <h3>Color for each part</h3>
              {COLOR_SLOTS.map((slot, index) => (slot.id === "button" && ownButtons ? null : <ColorRow key={slot.id} index={index} />))}
              <p>Shifting moves through the theme’s colors. A name turns plain when its color would be lost on the bar.</p>
            </div>
          )}
          {painted && (
            <div className={styles.part}>
              <h3>Your own buttons</h3>
              <p>Change one kind of button and leave the rest of the style as it is. Picking a style again brings its buttons back.</p>
              {customButtons && <Switch label="Use my own buttons" on={ownButtons} onChange={setOwnButtons} />}
              <button type="button" className={styles.action} aria-expanded={editing} onClick={() => setEditing(!editing)}>
                {editing ? "Close the button editor" : "Open the button editor"}
              </button>
              {editing && <ButtonCatalog weights={buttons} onChange={setButtons} />}
            </div>
          )}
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
