import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./ToolsMenu.module.css";
import { HapticToggle } from "./HapticToggle";

export type ToolsMenuProps = {
  columns?: number;
  onColumnsChange?: (columns: number) => void;
  columnsMin?: number;
  columnsMax?: number;
  placement?: "page" | "inline";
  menuLabel?: string;
  browseMode?: "text" | "catalog" | "scroll";
  onBrowseMode?: (mode: "text" | "catalog" | "scroll") => void;
  sortKey?: string;
  sortOptions?: { key: string; label: string }[];
  onSort?: (key: string) => void;
  sortDir?: "asc" | "desc";
  onSortDir?: () => void;
  pageSize?: number;
  pageSizes?: number[];
  onPageSize?: (size: number) => void;
  children?: ReactNode;
};

/**
 * Discreet ⋯ menu for page settings.
 * Positioned on the right, level with the search bar.
 */
export function ToolsMenu({
  columns,
  onColumnsChange,
  columnsMin = 1,
  columnsMax = 8,
  placement = "page",
  menuLabel = "Page settings",
  browseMode,
  onBrowseMode,
  sortKey,
  sortOptions,
  onSort,
  sortDir,
  onSortDir,
  pageSize,
  pageSizes,
  onPageSize,
  children,
}: ToolsMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`${styles.anchor}${placement === "inline" ? ` ${styles.inline}` : ""}`} ref={rootRef}>
      <button
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ""}`}
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={styles.dots} aria-hidden>
          <span />
          <span />
          <span />
        </span>
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          {onBrowseMode && browseMode && (
            <div className={styles.menuSection}>
              <div className={styles.menuHeading}>View</div>
              <div className={styles.seg} role="group" aria-label="Result view">
                {(["text", "catalog", "scroll"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className="btn-choice"
                    aria-pressed={browseMode === mode}
                    onClick={() => onBrowseMode(mode)}
                  >
                    {mode === "text" ? "Text" : mode === "catalog" ? "Catalog" : "Scroll"}
                  </button>
                ))}
              </div>
            </div>
          )}
          {onSort && sortOptions && sortKey != null && (
            <div className={styles.menuSection}>
              <div className={styles.menuHeading}>Sort</div>
              <select
                className={styles.select}
                value={sortKey}
                aria-label="Sort"
                onChange={(e) => onSort(e.target.value)}
              >
                {sortOptions.map((o) => (
                  <option key={o.key} value={o.key}>{o.label}</option>
                ))}
              </select>
              <div className={styles.seg}>
                {onSortDir && (
                  <button type="button" className="btn-choice" onClick={onSortDir}>
                    {sortDir === "desc" ? "Z → A" : "A → Z"}
                  </button>
                )}
                {onPageSize && pageSizes && pageSize != null && pageSizes.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="btn-choice"
                    aria-pressed={pageSize === n}
                    onClick={() => onPageSize(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          {onColumnsChange && columns != null && (
            <div className={styles.menuSection}>
              <div className={styles.menuHeading}>Catalog size</div>
              <label className={styles.sizeRow} htmlFor="tools-card-size">
                <input
                  id="tools-card-size"
                  className={styles.sizeRange}
                  type="range"
                  min={columnsMin}
                  max={columnsMax}
                  step={1}
                  value={columnsMax + columnsMin - columns}
                  onChange={(e) => {
                    const size = Number(e.target.value);
                    onColumnsChange(columnsMax + columnsMin - size);
                  }}
                />
                <span className={styles.sizeValue}>{columns} col</span>
              </label>
            </div>
          )}
          {children}
          <div className={styles.menuSection}>
            <HapticToggle />
          </div>
        </div>
      )}
    </div>
  );
}
