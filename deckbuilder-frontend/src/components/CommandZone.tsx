import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { DeckCard } from "../types/deck";
import { CommanderArt } from "./CommanderArt";
import { DroppableRegion, boardDropId } from "./ImageDeckDnd";
import { ManaCost } from "./ManaCost";
import styles from "./CommandZone.module.css";

type Props = {
  look: "header" | "banner";
  cards: DeckCard[];
  /** Fills the zone while there is no commander. */
  empty: ReactNode;
  imageFor: (card: DeckCard) => string | undefined;
  illegal: (card: DeckCard) => boolean;
  onOpen: (card: DeckCard) => void;
  onMenu: (card: DeckCard, x: number, y: number) => void;
  /** The art is being moved. */
  editing: boolean;
  /** Left out for people who can't keep a position. */
  onAdjust?: () => void;
  onDone: () => void;
  /** Hands over the element that dragged cards can be dropped on. */
  zoneRef: (el: HTMLElement | null) => void;
};

/** The commander apart from the card list: a line under the deck's name, or a banner above the cards. */
export function CommandZone({ look, cards, empty, imageFor, illegal, onOpen, onMenu, editing, onAdjust, onDone, zoneRef }: Props) {
  const banner = look === "banner";
  return (
    <section
      ref={zoneRef}
      className={`${styles.zone} ${banner ? styles.banner : styles.line}${cards.length ? "" : ` ${styles.empty}`}`}
      data-dual={cards.length > 1 ? "" : undefined}
      aria-label={cards.length > 1 ? "Commanders" : "Commander"}
    >
      {banner && <CommanderArt cards={cards} look="banner" imageFor={imageFor} editing={editing} onDone={onDone} />}
      {(banner || !cards.length) && (
        <span className={styles.label}>{cards.length > 1 ? "Commanders" : "Commander"}</span>
      )}
      {cards.length ? (
        <ul className={styles.cards}>
          {cards.map((card) => {
            const image = banner ? undefined : imageFor(card);
            return (
              <li
                key={card.id}
                data-deck-card={`${card.oracle_id.toLowerCase()}:${card.board}`}
                className={illegal(card) ? styles.illegal : undefined}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onMenu(card, e.clientX, e.clientY);
                }}
              >
                <button type="button" className={styles.name} onClick={() => onOpen(card)}>
                  {image && <img src={image} alt="" />}
                  <span>{card.name}</span>
                </button>
                <button
                  type="button"
                  className={`btn-icon ${styles.more}`}
                  aria-label={`Options for ${card.name}`}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    onMenu(card, r.left, r.bottom);
                  }}
                >
                  ⋮
                </button>
                <span className={styles.facts}>
                  <ManaCost cost={card.mana_cost} size={14} />
                  {banner && <span>{card.type_line}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        empty
      )}
      {onAdjust && cards.length > 0 && !editing && (
        <button type="button" className={`btn-icon ${styles.adjust}`} aria-label="Position the art" title="Position the art" onClick={onAdjust}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
          </svg>
        </button>
      )}
    </section>
  );
}

/** Lets a card dragged in the views below land on the zone, which sits outside them. */
export function CommandDrop({ zone }: { zone: HTMLElement | null }) {
  if (!zone) return null;
  return createPortal(
    <DroppableRegion id={boardDropId("commander")} dataBoard="commander" className={styles.drop} activeClassName={styles.dropOver}>
      {null}
    </DroppableRegion>,
    zone
  );
}
