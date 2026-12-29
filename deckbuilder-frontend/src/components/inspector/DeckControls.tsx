import { useLayoutEffect, useRef, useState } from "react";
import type { DeckBoard, DeckTag } from "../../types/deck";
import type { CardInspectorDeckControls } from "./types";
import styles from "../CardInspectorModal.module.css";

const BOARD_ORDER: DeckBoard[] = ["main", "side", "maybe", "commander"];
const BOARD_LABEL: Record<DeckBoard, string> = {
  main: "Main",
  side: "Side",
  maybe: "Maybe",
  commander: "Cmd",
};

function DeckTagRows({
  tags,
  assigned,
  isOwner,
  onToggle,
}: {
  tags: DeckTag[];
  assigned: Set<string>;
  isOwner: boolean;
  onToggle: (tag: DeckTag) => void;
}) {
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const pendingRects = useRef<Map<string, DOMRect> | null>(null);
  const [exitingId, setExitingId] = useState<string | null>(null);
  const [arrivingId, setArrivingId] = useState<string | null>(null);
  const busy = useRef(false);

  useLayoutEffect(() => {
    const firsts = pendingRects.current;
    if (!firsts) return;
    pendingRects.current = null;
    for (const [id, first] of firsts) {
      const node = nodes.current.get(id);
      if (!node) continue;
      const last = node.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      node.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }
  }, [assigned]);

  function handleToggle(tag: DeckTag) {
    if (!isOwner || busy.current) return;
    busy.current = true;
    setExitingId(tag.id);
    window.setTimeout(() => {
      const rects = new Map<string, DOMRect>();
      for (const [id, node] of nodes.current) {
        if (id === tag.id) continue;
        rects.set(id, node.getBoundingClientRect());
      }
      pendingRects.current = rects;
      onToggle(tag);
      setExitingId(null);
      setArrivingId(tag.id);
      window.setTimeout(() => {
        setArrivingId((cur) => (cur === tag.id ? null : cur));
        busy.current = false;
      }, 280);
    }, 280);
  }

  const activeTags = tags.filter((t) => assigned.has(t.id));
  const availableTags = tags.filter((t) => !assigned.has(t.id));

  function chip(tag: DeckTag, on: boolean) {
    return (
      <button
        key={tag.id}
        type="button"
        ref={(n) => {
          if (n) nodes.current.set(tag.id, n);
          else nodes.current.delete(tag.id);
        }}
        className={`${styles.tagChip}${on ? ` ${styles.tagChipOn}` : ""}${
          exitingId === tag.id ? ` ${styles.tagChipExit}` : ""
        }${arrivingId === tag.id ? ` ${styles.tagChipEnter}` : ""}`}
        disabled={!isOwner}
        style={
          on
            ? { borderColor: tag.color, background: `${tag.color}33` }
            : undefined
        }
        onClick={() => handleToggle(tag)}
      >
        <span className={styles.tagLabel}>{tag.name}</span>
      </button>
    );
  }

  return (
    <div className={styles.tagLane}>
      <span className={styles.extraLabel}>Tags</span>
      <div className={styles.tagList}>
        {activeTags.length === 0 && <span className={styles.tagEmpty}>None</span>}
        {activeTags.map((t) => chip(t, true))}
        {availableTags.map((t) => chip(t, false))}
      </div>
    </div>
  );
}

/** Board, copies and tags of the card in the deck it was opened from. */
export function DeckControls({ deck, onRemove }: { deck: CardInspectorDeckControls; onRemove?: () => void }) {
  const [newTagName, setNewTagName] = useState("");
  const [tagBusy, setTagBusy] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const assigned = new Set(deck.card.tag_ids ?? []);

  return (
    <section className={styles.deckControls} aria-label="In this deck">
      <h3 className={styles.extraLabel}>In this deck</h3>
      <div className={styles.controlStrip}>
        <div
          className={styles.boardSlide}
          role="group"
          aria-label="Board"
          style={{ ["--i" as string]: Math.max(0, BOARD_ORDER.indexOf(deck.card.board)) }}
        >
          <span className={styles.boardThumb} aria-hidden />
          {BOARD_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={deck.card.board === id ? styles.boardOptOn : styles.boardOpt}
              disabled={!deck.isOwner}
              aria-pressed={deck.card.board === id}
              onClick={() => deck.onBoard(id)}
            >
              {BOARD_LABEL[id]}
            </button>
          ))}
        </div>
        <div className={styles.qtyControls}>
          <button
            type="button"
            className={styles.qtyBtn}
            disabled={!deck.isOwner}
            aria-label="Decrease quantity"
            onClick={() => deck.onQty(-1)}
          >
            −
          </button>
          <span className={styles.qtyValue}>{deck.card.quantity}</span>
          <button
            type="button"
            className={styles.qtyBtn}
            disabled={!deck.isOwner}
            aria-label="Increase quantity"
            onClick={() => deck.onQty(1)}
          >
            +
          </button>
        </div>
      </div>
      <div className={styles.tagLane}>
        <DeckTagRows
          tags={deck.tags}
          assigned={assigned}
          isOwner={deck.isOwner}
          onToggle={deck.onToggleTag}
        />
        {deck.isOwner && deck.onCreateTag && (
          addingTag ? (
            <form
              className={styles.tagCreate}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                setNewTagName("");
                setAddingTag(false);
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const next = newTagName.trim();
                if (!next || tagBusy) return;
                setTagBusy(true);
                void Promise.resolve(deck.onCreateTag!(next)).finally(() => {
                  setNewTagName("");
                  setTagBusy(false);
                  setAddingTag(false);
                });
              }}
            >
              <input
                className={styles.tagCreateInput}
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="New tag"
                maxLength={32}
                aria-label="New deck tag"
                autoFocus
              />
              <button type="submit" className={styles.tagCreateBtn} disabled={tagBusy || !newTagName.trim()}>
                Add
              </button>
            </form>
          ) : (
            <button type="button" className={styles.tagAdd} onClick={() => setAddingTag(true)}>
              + Tag
            </button>
          )
        )}
      </div>
      {deck.isOwner && onRemove && (
        <button type="button" className={styles.quietRemove} onClick={onRemove}>
          Remove from this deck
        </button>
      )}
    </section>
  );
}
