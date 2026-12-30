import type { ComboCard } from "../lib/combos";
import { kindOf, type DeckLink } from "../lib/links";
import type { DeckLinks } from "../hooks/useDeckLinks";
import type { DeckCard } from "../types/deck";
import { LinkArt } from "./LinkArt";
import styles from "./DeckLinkBar.module.css";

const NEAR = 2;

/** The one card that would finish this link, if one is all it takes. */
function finisher(link: DeckLink, fits: (card: ComboCard) => boolean): ComboCard | null {
  if (link.need - link.have !== 1) return null;
  const part = link.parts.find((item) => !item.filled);
  return part?.cards.find((item) => fits(item.card))?.card ?? null;
}

/** Above the cards: which combos this deck has and what would finish the next one, or the links of the picked card. */
export function DeckLinkBar({ links, cards, onAdd }: {
  links: DeckLinks;
  cards: DeckCard[];
  onAdd: (card: ComboCard) => void;
}) {
  const { focus, focused, fits } = links;

  if (focus) {
    const card = cards.find((item) => item.oracle_id.toLowerCase() === focus.oracle);
    return (
      <section className={styles.bar} aria-label={`Links of ${focus.name}`}>
        <strong>{focus.name}</strong>
        {focused.length === 0 && <span className={styles.quiet}>No links in this deck yet.</span>}
        {focused.map((link) => {
          const add = finisher(link, fits);
          return (
            <span key={link.combo.id} className={styles.link}>
              <button type="button" className={`btn-menu ${styles.name}`} data-kind={kindOf(link.combo)} onClick={() => links.edit(link.combo.id)} aria-label={`Edit ${link.combo.name}`}>
                <span>{link.combo.name}</span>
              </button>
              {add ? <AddCard card={add} onAdd={onAdd} /> : !link.ready && <span className={styles.quiet}>{link.have} of {link.need}</span>}
            </span>
          );
        })}
        <span className={styles.end}>
          {card && <button type="button" className={`btn-action ${styles.act}`} onClick={() => links.start(card)}>Link to…</button>}
          <button type="button" className={`btn-icon ${styles.close}`} aria-label="Stop showing links" onClick={links.clear}>×</button>
        </span>
      </section>
    );
  }

  const combos = links.links.filter((link) => kindOf(link.combo) === "combo" && link.need > 1);
  const ready = combos.filter((link) => link.ready).length;
  const near = combos.flatMap((link) => {
    const card = finisher(link, fits);
    return card ? [{ link, card }] : [];
  });
  if (!ready && !near.length) return null;
  return (
    <section className={styles.bar} aria-label="Combos in this deck">
      <strong className={styles.ready}>{ready ? `${ready} combo${ready === 1 ? "" : "s"} ready` : "One card away"}</strong>
      {near.slice(0, NEAR).map(({ link, card }) => (
        <span key={link.combo.id} className={styles.link}>
          <AddCard card={card} onAdd={onAdd} />
          <span className={styles.quiet}>for {link.combo.name}</span>
        </span>
      ))}
      {near.length > NEAR && <span className={styles.quiet}>{near.length - NEAR} more in Combos</span>}
    </section>
  );
}

function AddCard({ card, onAdd }: { card: ComboCard; onAdd: (card: ComboCard) => void }) {
  return (
    <button type="button" className={`btn-action ${styles.add}`} onClick={() => onAdd(card)}>
      <LinkArt card={card} className={styles.art} />
      Add {card.name}
    </button>
  );
}
