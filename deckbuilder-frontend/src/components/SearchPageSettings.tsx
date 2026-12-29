import { useSyncExternalStore } from "react";
import { CardSizeSlider } from "./CardSizeSlider";
import { getSearchPageControls, subscribeSearchPageControls } from "../lib/searchPageControls";
import styles from "./SettingsDrawer.module.css";

export function SearchPageSettings() {
  const controls = useSyncExternalStore(subscribeSearchPageControls, getSearchPageControls, getSearchPageControls);
  if (!controls) return null;

  return (
    <>
      <div className={styles.field}>
        <div className={styles.sectionTitle}>Look</div>
        <div className={styles.seg} role="group" aria-label="Result view">
          {(["text", "catalog", "scroll"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className="btn-choice"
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
              className="btn-choice"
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
              className="btn-choice"
              aria-pressed={controls.pageSize === size}
              onClick={() => controls.setPageSize(size)}
            >
              {size}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
