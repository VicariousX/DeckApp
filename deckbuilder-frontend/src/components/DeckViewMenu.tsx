import { useEffect, useState } from "react";
import type { CardSortKey, DeckGroupMode, DeckViewMode, SortDir } from "../lib/deckPreferences";
import { getDeckScrollText, onDeckScrollText, setDeckScrollText } from "../lib/deckScrollPreference";
import { BarMenu } from "./BarMenu";
import { CardSizeSlider } from "./CardSizeSlider";
import { PillSwitch } from "./PillSwitch";
import styles from "./SettingsDrawer.module.css";

const GROUPS: [DeckGroupMode, string][] = [
  ["type", "Type"],
  ["tag", "Tags"],
  ["none", "List"],
  ["grid", "Grid"],
];

const VIEWS: [DeckViewMode, string][] = [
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

const DIRS: [SortDir, string][] = [
  ["asc", "Ascending"],
  ["desc", "Descending"],
];

export type DeckViewControls = {
  viewMode: DeckViewMode;
  groupMode: DeckGroupMode;
  cardSort: CardSortKey;
  sortDir: SortDir;
  onView: (mode: DeckViewMode) => void;
  onGroup: (mode: DeckGroupMode) => void;
  onSort: (sort: CardSortKey) => void;
  onDir: (dir: SortDir) => void;
};

function Choices<T extends string>({
  label, options, value, onChange,
}: {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.seg} role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          className={value === id ? styles.segOn : undefined}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** How the deck is shown. Nothing here changes the deck itself. */
export function DeckViewMenu({
  viewMode, groupMode, cardSort, sortDir, onView, onGroup, onSort, onDir,
}: DeckViewControls) {
  const [textScroll, setTextScroll] = useState(getDeckScrollText);
  useEffect(() => onDeckScrollText(() => setTextScroll(getDeckScrollText())), []);
  const groups = GROUPS.filter(([mode]) => viewMode === "image" || mode !== "grid");

  return (
    <BarMenu label="View">
      {() => (
        <>
          <div className={styles.field}>
            <div className={styles.sectionTitle}>Show as</div>
            <Choices label="Show as" options={VIEWS} value={viewMode} onChange={onView} />
            {viewMode === "image" && <CardSizeSlider sizeKey="deck" />}
          </div>
          <div className={styles.field}>
            <div className={styles.sectionTitle}>Group by</div>
            <Choices label="Group by" options={groups} value={groupMode} onChange={onGroup} />
          </div>
          <div className={styles.field}>
            <div className={styles.sectionTitle}>Sort by</div>
            <select
              className={styles.select}
              aria-label="Sort by"
              value={cardSort}
              onChange={(e) => onSort(e.target.value as CardSortKey)}
            >
              {SORTS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
            <Choices label="Sort direction" options={DIRS} value={sortDir} onChange={onDir} />
          </div>
          <PillSwitch checked={textScroll} onChange={setDeckScrollText} label="Oracle text in scroll view" />
        </>
      )}
    </BarMenu>
  );
}
