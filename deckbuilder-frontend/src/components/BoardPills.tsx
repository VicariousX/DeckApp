import type { DeckBoard } from "../types/deck";
import { BOARD_ORDER, BOARD_SHORT } from "./boardNames";
import styles from "../pages/DeckBuilderPage.module.css";

/** Pick a board: where new cards go, or where one card is. */
export function BoardPills({
  boards,
  value,
  onChange,
  label = "Add to",
}: {
  boards: { id: DeckBoard }[];
  value: DeckBoard;
  onChange: (board: DeckBoard) => void;
  label?: string;
}) {
  return (
    <div className={styles.boardPills} role="radiogroup" aria-label={label}>
      {BOARD_ORDER.filter((id) => boards.some((board) => board.id === id)).map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          className={value === id ? styles.boardPillOn : styles.boardPill}
          onClick={() => onChange(id)}
        >
          {BOARD_SHORT[id]}
        </button>
      ))}
    </div>
  );
}
