import { useSyncExternalStore, useEffect, useState } from "react";
import {
  getDeckPageControls,
  subscribeDeckPageControls,
  type DeckGroupMode,
} from "../lib/deckPageControls";
import type { CardSortKey } from "../lib/deckPreferences";
import { getDeckScrollText, onDeckScrollText, setDeckScrollText } from "../lib/deckScrollPreference";
import { CardSizeSlider } from "./CardSizeSlider";
import { PillSwitch } from "./PillSwitch";
import { Button } from "./Button";
import styles from "./SettingsDrawer.module.css";

const GROUPS: [DeckGroupMode, string][] = [
  ["type", "Type"],
  ["tag", "Tags"],
  ["none", "List"],
  ["grid", "Grid"],
];

const VIEWS: ["text" | "image", string][] = [
  ["text", "Text"],
  ["image", "Images"],
];

const SORTS: [CardSortKey, string][] = [
  ["default", "Default"],
  ["name", "Name"],
  ["cmc", "Mana value"],
  ["type", "Type"],
  ["qty", "Quantity"],
];

export function DeckPageSettings() {
  const controls = useSyncExternalStore(subscribeDeckPageControls, getDeckPageControls, getDeckPageControls);
  const [textScroll, setTextScroll] = useState(getDeckScrollText);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => onDeckScrollText(() => setTextScroll(getDeckScrollText())), []);

  return (
    <>
      <div className={styles.field}>
        <div className={styles.sectionTitle}>Look</div>
        {controls && (
          <div className={styles.seg} role="group" aria-label="View">
            {VIEWS.map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={controls.viewMode === mode ? styles.segOn : undefined}
                aria-pressed={controls.viewMode === mode}
                onClick={() => controls.setView(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {controls && (
          <div className={styles.seg} role="group" aria-label="Arrange">
            {GROUPS.filter(([mode]) => controls.viewMode === "image" || mode !== "grid").map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={controls.groupMode === mode ? styles.segOn : undefined}
                aria-pressed={controls.groupMode === mode}
                onClick={() => controls.setGroup(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <CardSizeSlider sizeKey="deck" />
        <PillSwitch checked={textScroll} onChange={setDeckScrollText} label="Oracle text in scroll view" />
      </div>

      {controls && (
        <div className={styles.field}>
          <div className={styles.sectionTitle}>Order</div>
          <select
            className={styles.select}
            aria-label="Sort"
            value={controls.cardSort}
            onChange={(e) => controls.setSort(e.target.value as CardSortKey)}
          >
            {SORTS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
          <div className={styles.seg} role="group" aria-label="Sort direction">
            {(["asc", "desc"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                className={controls.sortDir === dir ? styles.segOn : undefined}
                aria-pressed={controls.sortDir === dir}
                onClick={() => controls.setDir(dir)}
              >
                {dir === "asc" ? "Ascending" : "Descending"}
              </button>
            ))}
          </div>
        </div>
      )}

      {controls?.isOwner && (
        <div className={styles.field}>
          <div className={styles.sectionTitle}>Deck</div>
          {controls.formats.length > 0 && (
            <select
              className={styles.select}
              aria-label="Format"
              value={controls.formatId}
              onChange={(e) => controls.setFormat(e.target.value)}
            >
              {controls.formats.map((format) => (
                <option key={format.id} value={format.id}>{format.name}</option>
              ))}
            </select>
          )}
          <PillSwitch checked={controls.isComplete} onChange={() => controls.onToggleComplete()} label="Complete" />
          <PillSwitch checked={controls.isPublic} onChange={() => controls.onTogglePublic()} label="Public" />
        </div>
      )}

      {controls?.tools ? (
        <div className={styles.field}>
          <div className={styles.sectionTitle}>Tools</div>
          {controls.tools}
        </div>
      ) : null}

      {controls && (controls.canCopy || controls.isOwner || controls.parentId) && (
        <div className={styles.field}>
          <div className={styles.sectionTitle}>More</div>
          {controls.canCopy && (
            <>
              <Button type="button" level="plain" className={styles.action} onClick={controls.onClone}>Clone</Button>
              <Button type="button" level="plain" className={styles.action} onClick={controls.onBranches}>Branches</Button>
            </>
          )}
          {controls.isOwner && (
            <Button
              type="button"
              level="plain"
              className={styles.action}
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((open) => !open)}
            >
              History
            </Button>
          )}
          {historyOpen && (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "0.2rem" }}>
              {controls.history.length === 0 && (
                <li style={{ color: "var(--color-text-muted)", fontSize: "0.82rem", padding: "0 0.7rem" }}>No saved edits yet.</li>
              )}
              {controls.history.map((snap) => (
                <li key={snap.at}>
                  <Button type="button" level="plain" className={styles.action} onClick={() => controls.onRestore(snap.at)}>
                    {new Date(snap.at).toLocaleString()} · {snap.label}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {controls.parentId && (
            <Button to={`/deck/${controls.parentId}`} level="plain" className={styles.action}>Parent</Button>
          )}
        </div>
      )}
    </>
  );
}
