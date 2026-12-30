import { useState } from "react";
import { Link } from "react-router-dom";
import type { DeckLinks } from "../hooks/useDeckLinks";
import type { ComboCard } from "../lib/combos";
import { kindOf, type DeckLink, type LinkPart } from "../lib/links";
import { Button } from "./Button";
import { LinkArt } from "./LinkArt";
import { LinkWorkspace } from "./web/LinkWorkspace";
import styles from "./DeckComboPanel.module.css";

const VIEW = "deckapp.deckCombos.view";

type Props = {
  deckId: string;
  links: DeckLinks;
  onAdd: (card: ComboCard) => void;
};

/** Every link that touches this deck, as a web or as a list of what each still needs. */
export function DeckComboPanel({ deckId, links, onAdd }: Props) {
  const [view, setView] = useState<"web" | "list">(() => (localStorage.getItem(VIEW) === "list" ? "list" : "web"));
  const pick = (next: "web" | "list") => {
    localStorage.setItem(VIEW, next);
    setView(next);
  };
  const { combos, loaded, error } = links;
  const ready = links.links.filter((link) => link.ready);
  const started = links.links.filter((link) => !link.ready);

  const { suggestions } = links;
  const found = suggestions.on ? suggestions.total : 0;
  const web = links.links.length > 0 || suggestions.total > 0;

  let note: string;
  if (!combos.length && error) note = "Your combos could not be loaded. Check your connection. This will try again.";
  else if (!combos.length && !loaded) note = "Loading your combos…";
  else if (suggestions.loading && !links.links.length) note = "Looking for synergies in this deck…";
  else if (found && !links.links.length) note = "Nothing of your own here yet. These are suggestions from the marks on your cards.";
  else if (!combos.length) note = "No combos yet. Make a link between two or more cards to start.";
  else if (!links.links.length) note = "None of your combos share a card with this deck.";
  else note = `${ready.length} in this deck · ${started.length} started`;
  if (found && links.links.length) note += ` · ${suggestions.list.length < found ? `${suggestions.list.length} of ` : ""}${found} suggested`;
  if (suggestions.failed) note += " · Suggestions could not be loaded";

  return (
    <div className={styles.list}>
      <div className={styles.top}>
        {web && (
          <div className={`btn-group ${styles.views}`} role="group" aria-label="View">
            <button type="button" className="btn-choice" aria-pressed={view === "web"} onClick={() => pick("web")}>Web</button>
            <button type="button" className="btn-choice" aria-pressed={view === "list"} onClick={() => pick("list")}>List</button>
          </div>
        )}
        <p className={styles.note}>{note}</p>
        {suggestions.on && suggestions.hidden > 0 && (
          <button type="button" className={`btn-menu ${styles.all}`} onClick={suggestions.unhide}>Bring back hidden</button>
        )}
        {suggestions.on && (suggestions.every || found > suggestions.list.length) && (
          <button type="button" className={`btn-menu ${styles.all}`} onClick={suggestions.showEvery}>{suggestions.every ? "Show fewer suggestions" : `Show all ${found} suggestions`}</button>
        )}
        {suggestions.on && (
          <button type="button" className={`btn-menu ${styles.all}`} disabled={suggestions.busy} title="Look at the card marks again" onClick={suggestions.refresh}>{suggestions.busy ? "Refreshing…" : "Refresh suggestions"}</button>
        )}
        <Link to="/combos" className={`btn-menu ${styles.all}`}>All combos</Link>
        <Button kind="main" className={styles.new} onClick={() => links.start()}>New link</Button>
      </div>
      {view === "web" && web && (
        <LinkWorkspace
          id={`deck.${deckId}`}
          combos={links.shown}
          inDeck={links.inDeck}
          focus={links.focus}
          onFocus={links.look}
          draft={links.draft}
          onChange={links.change}
          onStart={links.start}
          onEdit={links.edit}
          onUpdate={links.update}
          onDelete={links.remove}
          onAdd={onAdd}
          fits={links.fits}
          suggestions={{ ...suggestions, onKeep: links.keep, onAdjust: links.adjust, onHide: links.hide }}
        />
      )}
      {view === "list" && ready.length > 0 && <Section title="In this deck" rows={ready} links={links} onAdd={onAdd} />}
      {view === "list" && started.length > 0 && <Section title="Started" rows={started} links={links} onAdd={onAdd} />}
      {view === "list" && suggestions.list.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>Suggested</h3>
          <div className={styles.grid}>
            {suggestions.list.map((item) => (
              <article key={item.id} className={styles.combo}>
                <header className={styles.comboHead}>
                  <strong data-kind={kindOf(item.combo)}>{item.combo.name}</strong>
                  {item.into && <span>New cards</span>}
                  <button type="button" className={`btn-action ${styles.edit}`} aria-label={`Hide ${item.combo.name}`} onClick={() => links.hide(item)}>Hide</button>
                  <button
                    type="button"
                    className={`btn-main ${styles.edit}`}
                    aria-label={`Keep ${item.combo.name}`}
                    onClick={() => (item.combo.kind === "combo" ? links.adjust(item) : links.keep(item))}
                  >
                    Keep
                  </button>
                </header>
                {item.combo.columns.map((part, i) => (
                  <div key={part.id} className={styles.guess}>
                    {part.label && <em>{part.label}</em>}
                    <p>{i > 0 && !part.label && "with "}{part.cards.map((card) => card.name).join(", ")}</p>
                  </div>
                ))}
                {item.more.length > 0 && <button type="button" className={`btn-menu ${styles.more}`} onClick={() => suggestions.widen(item, true)}>Show {item.more.length} more</button>}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Section({ title, rows, links, onAdd }: Omit<Props, "deckId"> & { title: string; rows: DeckLink[] }) {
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
            {!link.ready && clash(link) && <p className={styles.clash}>The cards in this deck don’t all work together.</p>}
            {link.parts.map((part, i) => (
              <Part key={part.id} part={part} first={i === 0} fits={links.fits} onAdd={onAdd} />
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}

/** A card for every part is in the deck, and still it isn't ready. */
const clash = (link: DeckLink) => link.parts.every((part) => part.cards.some((item) => item.inDeck));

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
          {part.cards.map(({ card, inDeck, helps }) => (
            <li key={card.oracle_id} className={inDeck ? styles.in : styles.missing}>
              <LinkArt card={card} className={styles.art} />
              <span>{card.name}</span>
              {inDeck ? (
                <em>In deck</em>
              ) : !helps ? null : fits(card) ? (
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
