import { useEffect, useRef, useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import { themeById } from "../theme/themes";
import { ThemeCatalog } from "./ThemeCatalog";
import styles from "./ThemePicker.module.css";

export function ThemePicker() {
  const { theme, setTheme, mode, setMode, unlocked } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = themeById(theme);

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="Theme"
      >
        <span
          className={styles.swatch}
          style={{ background: current?.swatch ?? "var(--color-accent)" }}
          aria-hidden
        />
        <span className={styles.triggerLabel}>{current?.label ?? "Theme"}</span>
      </button>
      {open && (
        <div className={styles.panel} role="listbox" aria-label="Themes">
          <div className={styles.skyRow}>
            <div className={styles.seg} role="group" aria-label="Appearance mode">
              {([
                ["dark", "Dark"],
                ["light", "Light"],
                ["traditional", "Tune"],
                ["sky", "Sky"],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={mode === id ? styles.segOn : undefined}
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <ThemeCatalog
            theme={theme}
            unlocked={unlocked}
            onSelect={(id) => {
              setTheme(id);
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
