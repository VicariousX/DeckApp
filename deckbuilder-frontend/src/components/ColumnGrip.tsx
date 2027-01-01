import type { KeyboardEvent } from "react";
import styles from "../pages/DeckBuilderPage.module.css";

type Props = {
  name: string;
  /** Column keys on this board, in order. */
  keys: string[];
  at: number;
  onMove: (from: string, to: string) => void;
};

/** The dots on a column's heading. The whole heading can be dragged; with the keyboard, arrows move the column. */
export function ColumnGrip({ name, keys, at, onMove }: Props) {
  if (keys.length < 2) return null;
  const key = keys[at];

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
    const to = step && keys[at + step];
    if (!to) return;
    e.preventDefault();
    const board = e.currentTarget.closest<HTMLElement>("[data-col]")?.dataset.cols;
    onMove(key, to);
    // The column is drawn again in its new place, which drops the focus.
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-cols="${board}"][data-col="${CSS.escape(key)}"] [data-grip]`)?.focus();
    });
  }

  return (
    <button
      type="button"
      className={`btn-icon ${styles.columnGrip}`}
      data-grip=""
      aria-label={`Move ${name} column. Use the arrow keys, or drag.`}
      title="Drag to move this column"
      onKeyDown={onKeyDown}
    >
      <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true">
        {[2, 7, 12].map((y) => [2.5, 7.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" />))}
      </svg>
    </button>
  );
}
