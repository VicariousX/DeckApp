import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { DeckCard } from "../types/deck";
import { scryfallCdnImage } from "../utils/scryfall";
import { DroppableRegion, boardDropId } from "./ImageDeckDnd";
import { ManaCost } from "./ManaCost";
import styles from "./CommandZone.module.css";

function Art({ card }: { card: DeckCard }) {
  const [failed, setFailed] = useState(false);
  if (!card.scryfall_id || failed) return null;
  return <img src={scryfallCdnImage(card.scryfall_id, "art_crop")} alt="" draggable={false} onError={() => setFailed(true)} />;
}

/** Commander art across the back of a header or banner. Partners share the width. */
export function CommanderArt({ cards, look }: { cards: DeckCard[]; look: "header" | "banner" }) {
  if (!cards.length) return null;
  return (
    <div className={`${styles.art} ${look === "header" ? styles.headerArt : styles.bannerArt}`} aria-hidden>
      {cards.slice(0, 2).map((card) => <Art key={card.scryfall_id || card.id} card={card} />)}
    </div>
  );
}

type Props = {
  look: "header" | "banner";
  cards: DeckCard[];
  /** Fills the zone while there is no commander. */
  empty: ReactNode;
  imageFor: (card: DeckCard) => string | undefined;
  illegal: (card: DeckCard) => boolean;
  onOpen: (card: DeckCard) => void;
  onMenu: (card: DeckCard, x: number, y: number) => void;
  /** Hands over the element that dragged cards can be dropped on. */
  zoneRef: (el: HTMLElement | null) => void;
};

/** The commander apart from the card list: a line under the deck's name, or a banner above the cards. */
export function CommandZone({ look, cards, empty, imageFor, illegal, onOpen, onMenu, zoneRef }: Props) {
  const banner = look === "banner";
  return (
    <section
      ref={zoneRef}
      className={`${styles.zone} ${banner ? styles.banner : styles.line}${cards.length ? "" : ` ${styles.empty}`}`}
      aria-label={cards.length > 1 ? "Commanders" : "Commander"}
    >
      {banner && <CommanderArt cards={cards} look="banner" />}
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
