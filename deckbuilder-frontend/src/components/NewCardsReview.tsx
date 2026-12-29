import { useState } from "react";
import type { NewCardItem } from "../hooks/useNewCards";
import { useIsMobile } from "../hooks/useIsMobile";
import type { DeckBoard, DeckCard } from "../types/deck";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { Modal } from "./Modal";
import styles from "./NewCardsReview.module.css";

/** A quick look at the cards that came in from other pages, before getting on with the deck. */
export function NewCardsReview({ items, imageFor, onQty, onBoard, onDone }: {
  items: NewCardItem[];
  imageFor: (card: DeckCard) => string | undefined;
  onQty: (card: DeckCard, delta: number) => void;
  onBoard: (card: DeckCard, board: DeckBoard) => void;
  onDone: () => void;
}) {
  const isMobile = useIsMobile();
  const [dealt, setDealt] = useState<Record<string, string>>({});
  const total = items.reduce((sum, item) => sum + item.added, 0);
  const title = `${total} new card${total === 1 ? "" : "s"} in this deck`;

  function deal(item: NewCardItem, what: "remove" | "maybe") {
    if (what === "remove") onQty(item.card, -item.added);
    else onBoard(item.card, "maybe");
    setDealt((all) => ({ ...all, [item.card.id]: what === "remove" ? "Removed" : "In the maybeboard" }));
  }

  const body = (
    <div className={styles.body}>
      <p className={styles.note}>Added from other pages since you last opened it.</p>
      <ul className={styles.list}>
        {items.map((item) => {
          const { card, added } = item;
          const src = imageFor(card);
          return (
            <li key={card.id} className={styles.row} data-dealt={dealt[card.id] ? "" : undefined}>
              {src ? <img src={src} alt="" /> : <span className={styles.blank} />}
              <span className={styles.name}>
                {card.name}
                <small>
                  {added > 1 ? `${added} copies · ` : ""}
                  {card.type_line}
                </small>
              </span>
              {dealt[card.id] ? (
                <span className={styles.dealt}>{dealt[card.id]}</span>
              ) : (
                <span className={styles.actions}>
                  {/* Moving takes every copy, so it is only offered when all of them are new. */}
                  {card.board === "main" && added === card.quantity ? (
                    <Button kind="action" onClick={() => deal(item, "maybe")}>Maybe</Button>
                  ) : null}
                  <Button kind="action" className="is-danger" onClick={() => deal(item, "remove")}>Remove</Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <footer className={styles.foot}>
        <Button kind="main" className={styles.done} onClick={onDone}>
          {Object.keys(dealt).length ? "Done" : "Keep all"}
        </Button>
      </footer>
    </div>
  );

  return isMobile ? (
    <BottomSheet open onClose={onDone} title={title}>{body}</BottomSheet>
  ) : (
    <Modal onClose={onDone} style={{ width: "min(560px, 94vw)" }}>
      <h2 className={styles.title}>{title}</h2>
      {body}
    </Modal>
  );
}
