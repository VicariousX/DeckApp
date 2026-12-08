import { useSyncExternalStore } from "react";
import { CardSizeSlider } from "./CardSizeSlider";
import { PillSwitch } from "./PillSwitch";
import { Button } from "./Button";
import { getSearchPageControls, subscribeSearchPageControls } from "../lib/searchPageControls";
import styles from "./SettingsDrawer.module.css";

export function SearchPageSettings() {
  const controls = useSyncExternalStore(subscribeSearchPageControls, getSearchPageControls, getSearchPageControls);
  if (!controls) return null;
  const targets = [...controls.targets].sort((a, b) => {
    const ak = `${a.kind}:${a.id}`;
    const bk = `${b.kind}:${b.id}`;
    const ap = controls.pinned.includes(ak) ? 0 : 1;
    const bp = controls.pinned.includes(bk) ? 0 : 1;
    return ap - bp || a.name.localeCompare(b.name);
  });

  return (
    <>
      <div className={styles.field}>
        <div className={styles.sectionTitle}>Look</div>
        <div className={styles.seg} role="group" aria-label="Result view">
          {(["text", "catalog", "scroll"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={controls.browseMode === mode ? styles.segOn : undefined}
              aria-pressed={controls.browseMode === mode}
              onClick={() => controls.setBrowseMode(mode)}
            >
              {mode === "text" ? "Text" : mode === "catalog" ? "Catalog" : "Scroll"}
            </button>
          ))}
        </div>
        <CardSizeSlider sizeKey="search" />
      </div>
      <div className={styles.field}>
        <div className={styles.sectionTitle}>Order</div>
        <select
          className={styles.select}
          value={controls.sortKey}
          aria-label="Sort"
          onChange={(e) => controls.setSort(e.target.value)}
        >
          {controls.sortOptions.map((option) => (
            <option key={option.key} value={option.key}>{option.label}</option>
          ))}
        </select>
        <div className={styles.seg} role="group" aria-label="Sort direction">
          {(["asc", "desc"] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              className={controls.sortDir === dir ? styles.segOn : undefined}
              aria-pressed={controls.sortDir === dir}
              onClick={() => {
                if (controls.sortDir !== dir) controls.toggleDir();
              }}
            >
              {dir === "asc" ? "Ascending" : "Descending"}
            </button>
          ))}
        </div>
        <div className={styles.seg} role="group" aria-label="Cards per page">
          {controls.pageSizes.map((size) => (
            <button
              key={size}
              type="button"
              className={controls.pageSize === size ? styles.segOn : undefined}
              aria-pressed={controls.pageSize === size}
              onClick={() => controls.setPageSize(size)}
            >
              {size}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.field}>
        <div className={styles.sectionTitle}>Target</div>
        {targets.length === 0 ? (
          <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "0.82rem" }}>
            No targetable groups. Enable one from Drawers, Collections, or a deck.
          </p>
        ) : (
          <>
            <select
              className={styles.select}
              value={controls.targetKey}
              aria-label="Search target group"
              onChange={(e) => controls.setTarget(e.target.value)}
            >
              <option value="">None</option>
              {targets.map((target) => {
                const key = `${target.kind}:${target.id}`;
                return (
                  <option key={key} value={key}>
                    {controls.pinned.includes(key) ? "Pinned · " : ""}{target.kind} · {target.name}
                  </option>
                );
              })}
            </select>
            {controls.targetKey && (
              <Button type="button" level="plain" className={styles.action} onClick={() => controls.togglePin(controls.targetKey)}>
                {controls.pinned.includes(controls.targetKey) ? "Unpin this target" : "Pin this target"}
              </Button>
            )}
          </>
        )}
        <PillSwitch
          checked={controls.showTargetChip}
          onChange={controls.setShowTargetChip}
          label="Show target indicator"
        />
      </div>
    </>
  );
}
