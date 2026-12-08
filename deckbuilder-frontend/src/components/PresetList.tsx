import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./PresetList.module.css";

export function PresetList() {
  const { presets, savePreset, applyPreset, removePreset } = useTheme();
  const [name, setName] = useState("");

  return (
    <section className={styles.presets}>
      <h2>Presets</h2>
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
          aria-label="Preset name"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" data-choice disabled={!name.trim()}>
          Save
        </button>
      </form>
      {presets.length === 0 ? (
        <p>Saved looks stay on your profile.</p>
      ) : (
        <ul>
          {presets.map((preset) => (
            <li key={preset.id}>
              <button type="button" data-choice onClick={() => applyPreset(preset.id)}>
                {preset.name}
              </button>
              <button type="button" data-choice aria-label={`Remove ${preset.name}`} onClick={() => removePreset(preset.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
