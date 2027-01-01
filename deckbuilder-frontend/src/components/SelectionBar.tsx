import { BOARD_NAMES } from "../lib/deck/cardDrop";
import type { DeckBoard, DeckCard, DeckTag } from "../types/deck";
import { BOARD_ORDER } from "./boardNames";
import styles from "./SelectionBar.module.css";

type Props = {
  cards: DeckCard[];
  tags: DeckTag[];
  /** Lists to move to, while the deck is shown as lists. */
  lists: { board: DeckBoard; id: string; name: string }[];
  onAll: () => void;
  onBoard: (board: DeckBoard) => void;
  onList: (board: DeckBoard, id: string) => void;
  onTag: (tagId: string, add: boolean) => void;
  onRemove: () => void;
  onDone: () => void;
};

/** What can be done with the picked cards. Everything here can also be done by dragging them. */
export function SelectionBar({ cards, tags, lists, onAll, onBoard, onList, onTag, onRemove, onDone }: Props) {
  const none = cards.length === 0;
  const worn = tags.filter((tag) => cards.some((card) => card.tag_ids?.includes(tag.id)));
  const missing = tags.filter((tag) => cards.some((card) => !card.tag_ids?.includes(tag.id)));
  return (
    <div className={styles.bar} role="region" aria-label="Selected cards" data-peek-ui="">
      <div className={styles.head}>
        <span className={styles.count} aria-live="polite">
          {none ? "Tap cards to select" : `${cards.length} selected`}
        </span>
        <button type="button" className={`btn-action ${styles.button}`} onClick={onAll}>All</button>
      </div>
      <div className={styles.tools}>
        <select
          className={styles.select}
          aria-label="Move selected cards to"
          value=""
          disabled={none}
          onChange={(e) => {
            const [board, list] = e.target.value.split("/") as [DeckBoard, string | undefined];
            if (list) onList(board, list);
            else onBoard(board);
          }}
        >
          <option value="" disabled>Move…</option>
          {BOARD_ORDER.map((board) => (
            <option key={board} value={board} disabled={cards.every((card) => card.board === board)}>{BOARD_NAMES[board]}</option>
          ))}
          {lists.length > 0 && (
            <optgroup label="Lists">
              {lists.map((list) => (
                <option key={`${list.board}/${list.id}`} value={`${list.board}/${list.id}`}>
                  {list.board === "main" ? list.name : `${BOARD_NAMES[list.board]}: ${list.name}`}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <select
          className={styles.select}
          aria-label="Tag selected cards"
          value=""
          disabled={none || tags.length === 0}
          onChange={(e) => onTag(e.target.value.slice(1), e.target.value.startsWith("+"))}
        >
          <option value="" disabled>{tags.length ? "Tag…" : "No tags yet"}</option>
          {missing.length > 0 && (
            <optgroup label="Add">
              {missing.map((tag) => <option key={tag.id} value={`+${tag.id}`}>{tag.name}</option>)}
            </optgroup>
          )}
          {worn.length > 0 && (
            <optgroup label="Take off">
              {worn.map((tag) => <option key={tag.id} value={`-${tag.id}`}>{tag.name}</option>)}
            </optgroup>
          )}
        </select>
        <button type="button" className={`btn-action is-danger ${styles.button}`} disabled={none} onClick={onRemove}>Remove</button>
        <button type="button" className={`btn-action ${styles.button}`} onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
