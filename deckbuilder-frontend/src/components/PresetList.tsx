import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./PresetList.module.css";

/** Presets from before December 2026 could hold only a part of a look. */
const PARTS = { button: "Buttons only", background: "Background only", combined: null };

export function PresetList() {
  const { presets, savePreset, applyPreset, removePreset } = useTheme();
  const [name, setName] = useState("");

  return (
    <section className={styles.presets}>
      <h2>Saved looks</h2>
      <form
        className={styles.save}
        onSubmit={(event) => {
          event.preventDefault();
          savePreset(name);
          setName("");
        }}
      >
        <input
          value={name}
          maxLength={40}
          placeholder="Name this look"
          aria-label="Name for this look"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="weight-primary" data-choice disabled={!name.trim()}>
          Save
        </button>
      </form>
      {presets.length === 0 ? (
        <p>Name this look to keep it and come back to it later.</p>
      ) : (
        <ul>
          {presets.map((preset) => (
            <li key={preset.id}>
              <button type="button" className="weight-support" data-choice onClick={() => applyPreset(preset.id)}>
                <b>{preset.name}</b>
                {PARTS[preset.kind] && <span>{PARTS[preset.kind]}</span>}
              </button>
              <button type="button" className="weight-support" data-choice aria-label={`Remove ${preset.name}`} onClick={() => removePreset(preset.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}