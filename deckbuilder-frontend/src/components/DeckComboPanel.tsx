import { Link } from "react-router-dom";
import type { DeckLinks } from "../hooks/useDeckLinks";
import type { ComboCard } from "../lib/combos";
import { kindOf, type DeckLink, type LinkPart } from "../lib/links";
import { Button } from "./Button";
import { LinkArt } from "./LinkArt";
import styles from "./DeckComboPanel.module.css";

type Props = {
  links: DeckLinks;
  onAdd: (card: ComboCard) => void;
};

/** Every link that touches this deck, with what it still needs. */
export function DeckComboPanel({ links, onAdd }: Props) {
  const { combos, loaded, error } = links;
  const ready = links.links.filter((link) => link.ready);
  const started = links.links.filter((link) => !link.ready);

  let note: string;
  if (!combos.length && error) note = "Your combos could not be loaded. Check your connection. This will try again.";
  else if (!combos.length && !loaded) note = "Loading your combos…";
  else if (!combos.length) note = "No combos yet. Make a link between two or more cards to start.";
  else if (!links.links.length) note = "None of your combos share a card with this deck.";
  else note = `${ready.length} in this deck · ${started.length} started`;

  return (
    <div className={styles.list}>
      <div className={styles.top}>
        <p className={styles.note}>{note}</p>
        <Link to="/combos" className={`btn-menu ${styles.all}`}>All combos</Link>
        <Button kind="main" className={styles.new} onClick={() => links.start()}>New link</Button>
      </div>
      {ready.length > 0 && <Section title="In this deck" rows={ready} links={links} onAdd={onAdd} />}
      {started.length > 0 && <Section title="Started" rows={started} links={links} onAdd={onAdd} />}
    </div>
  );
}

function Section({ title, rows, links, onAdd }: Props & { title: string; rows: DeckLink[] }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{title}</h3>
      <div className={styles.grid}>
        {rows.map((link) => (
          <article key={link.combo.id} className={styles.combo}>
            <header className={styles.comboHead}>
              <strong data-kind={kindOf(link.combo)}>{link.combo.name || "Untitled"}</strong>
              <span>{link.ready ? "Ready" : `${link.have} of ${link.need}`}</span>
              <button type="button" className={`btn-action ${styles.edit}`} aria-label={`Edit ${link.combo.name}`} onClick={() => links.edit(link.combo.id)}>
                Edit
              </button>
            </header>
            {link.parts.map((part, i) => (
              <Part key={part.id} part={part} first={i === 0} fits={links.fits} onAdd={onAdd} />
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}

function Part({ part, first, fits, onAdd }: {
  part: LinkPart;
  first: boolean;
  fits: (card: ComboCard) => boolean;
  onAdd: (card: ComboCard) => void;
}) {
  const many = part.cards.length > 1;
  return (
    <>
      {!first && <span className={styles.and}>and</span>}
      <div className={styles.part} data-many={many || undefined}>
        {(many || part.role) && (
          <p className={styles.partHead}>
            <span>{many ? "One of these" : ""}</span>
            <em>{part.role}</em>
          </p>
        )}
        <ul className={styles.pieces}>
          {part.cards.map(({ card, inDeck }) => (
            <li key={card.oracle_id} className={inDeck ? styles.in : styles.missing}>
              <LinkArt card={card} className={styles.art} />
              <span>{card.name}</span>
              {inDeck ? (
                <em>In deck</em>
              ) : part.filled ? null : fits(card) ? (
                <button type="button" className="btn-action" aria-label={`Add ${card.name}`} onClick={() => onAdd(card)}>
                  Add
                </button>
              ) : (
                <small>Other colors</small>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
