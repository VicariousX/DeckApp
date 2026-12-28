import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import type { PresetKind } from "../theme/presets";
import styles from "./PresetList.module.css";

const KINDS: { id: PresetKind; label: string }[] = [
  { id: "button", label: "Button" },
  { id: "background", label: "Background" },
  { id: "combined", label: "Combined" },
];

export function PresetList() {
  const { simple, presets, savePreset, applyPreset, removePreset } = useTheme();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PresetKind>("combined");

  return (
    <section className={styles.presets}>
      <h2>Presets</h2>
      <form
        className={styles.save}
        onSubmit={(event) => {
          event.preventDefault();
          savePreset(name, simple ? "combined" : kind);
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
        <button type="submit" className="weight-primary" data-choice disabled={!name.trim()}>
          Save
        </button>
      </form>
      {!simple && <div className={styles.kinds} role="listbox" aria-label="What to save">
        {KINDS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-choice
            role="option"
            aria-selected={kind === item.id}
            className="weight-choice"
            onClick={() => setKind(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>}
      {presets.length === 0 ? (
        <p>Name this look to keep it. Saved looks stay on your profile.</p>
      ) : (
        <ul>
          {presets.map((preset) => (
            <li key={preset.id}>
              <button type="button" className="weight-support" data-choice onClick={() => applyPreset(preset.id)}>
                <b>{preset.name}</b>
                <span>{preset.simple ? "Simple" : KINDS.find((item) => item.id === preset.kind)?.label ?? "Combined"}</span>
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