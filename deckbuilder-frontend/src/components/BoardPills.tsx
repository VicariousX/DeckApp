import type { DeckBoard } from "../types/deck";
import styles from "../pages/DeckBuilderPage.module.css";

const BOARD_SHORT: Record<DeckBoard, string> = {
  commander: "Cmd",
  main: "Main",
  side: "Side",
  maybe: "Maybe",
};

const BOARD_ORDER: DeckBoard[] = ["main", "side", "maybe", "commander"];

/** Which board new cards go to. */
export function BoardPills({
  boards,
  value,
  onChange,
}: {
  boards: { id: DeckBoard }[];
  value: DeckBoard;
  onChange: (board: DeckBoard) => void;
}) {
  return (
    <div className={styles.boardPills} role="radiogroup" aria-label="Add to">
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
