import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { DeckLinks } from "../hooks/useDeckLinks";
import type { ComboCard, ComboLock } from "../lib/combos";
import { kindOf, partsAreIn, payoffsOf, type DeckLink, type LinkPart } from "../lib/links";
import { Button } from "./Button";
import { SourceLink } from "./SourceLink";
import { standingsOf, tagOfLink, type Standings } from "../lib/web/standing";
import { LinkArt } from "./LinkArt";
import { LinkTag } from "./web/LinkTag";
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
  const { taken } = suggestions;
  const [showTaken, setShowTaken] = useState(false);
  const guesses = suggestions.on ? suggestions.total : 0;
  const { found, confirmed, check, shown, deckCards } = links;
  const { sure } = check;
  const standings = useMemo(() => standingsOf(shown, confirmed, deckCards, sure), [shown, confirmed, deckCards, sure]);
  // With nothing in it yet, the map is still where links are made.
  const web = links.links.length > 0 || found.length > 0 || suggestions.total > 0 || loaded;

  let note: string;
  if (!combos.length && error) note = "Your combos could not be loaded. Check your connection. This will try again.";
  else if (!combos.length && !loaded) note = "Loading your combos…";
  else if ((suggestions.loading || check.busy) && !links.links.length) note = "Looking for synergies in this deck…";
  else if (found.length && !links.links.length) note = "None of your own here yet.";
  else if (guesses && !links.links.length) note = "Nothing of your own here yet. These are potential synergies, from the marks on your cards.";
  else if (!combos.length) note = "No combos yet. Make a link between two or more cards to start.";
  else if (!links.links.length) note = "None of your combos share a card with this deck.";
  else note = `${ready.length} of yours in this deck · ${started.length} started`;
  if (found.length) note += ` · ${found.length} verified ${found.length === 1 ? "combo" : "combos"} not saved yet`;
  if (guesses && (links.links.length || found.length)) note += ` · ${suggestions.list.length < guesses ? `${suggestions.list.length} of ` : ""}${guesses} potential ${guesses === 1 ? "synergy" : "synergies"}`;
  if (suggestions.failed) note += " · Potential synergies could not be loaded";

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
        {check.failed && (
          <button type="button" className={`btn-menu ${styles.all}`} onClick={check.retry}>Combos could not be checked. Try again</button>
        )}
        {suggestions.on && suggestions.hidden > 0 && (
          <button type="button" className={`btn-menu ${styles.all}`} onClick={suggestions.unhide}>Bring back hidden</button>
        )}
        {suggestions.on && taken.length > 0 && (
          <button type="button" className={`btn-menu ${styles.all}`} aria-expanded={showTaken} onClick={() => setShowTaken(!showTaken)}>{showTaken ? "Hide taken out" : `Taken out (${taken.length})`}</button>
        )}
        {suggestions.on && (suggestions.every || guesses > suggestions.list.length) && (
          <button type="button" className={`btn-menu ${styles.all}`} onClick={suggestions.showEvery}>{suggestions.every ? "Show fewer potential synergies" : `Show all ${guesses} potential synergies`}</button>
        )}
        {suggestions.on && (
          <button type="button" className={`btn-menu ${styles.all}`} disabled={suggestions.busy} title="Look at the card marks again" onClick={suggestions.refresh}>{suggestions.busy ? "Refreshing…" : "Refresh synergies"}</button>
        )}
        <Link to="/combos" className={`btn-menu ${styles.all}`}>All combos</Link>
        <Button kind="main" className={styles.new} onClick={() => links.start()}>New link</Button>
      </div>
      {suggestions.on && showTaken && taken.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>Taken out of potential synergies</h3>
          <ul className={styles.taken}>
            {taken.map((item) => (
              <li key={`${item.theme} ${item.card}`}>
                <span>{item.name} <em>from {item.from}</em></span>
                <button type="button" className={`btn-action ${styles.edit}`} aria-label={`Put ${item.name} back in ${item.from}`} onClick={() => suggestions.putBack(item)}>Put back</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {view === "web" && web && (
        <LinkWorkspace
          id={`deck.${deckId}`}
          combos={links.shown}
          inDeck={links.inDeck}
          deckCards={links.deckCards}
          focus={links.focus}
          onFocus={links.look}
          draft={links.draft}
          onChange={links.change}
          onStart={links.start}
          onEdit={links.edit}
          onUpdate={links.update}
          onDelete={links.remove}
          edits={{ mine: combos, onPut: links.put, onErase: links.remove, adopt: links.adopt }}
          onAdd={onAdd}
          fits={links.fits}
          found={{ list: found, onSave: links.saveFound, listed: confirmed, sure }}
          suggestions={{ ...suggestions, onKeep: links.keep, onAdjust: links.adjust, onHide: links.hide }}
        />
      )}
      {view === "list" && found.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>Verified combos in this deck, not saved yet</h3>
          <div className={styles.grid}>
            {found.map((item) => (
              <article key={item.combo.id} className={styles.combo}>
                <header className={styles.comboHead}>
                  <strong data-kind="combo">{item.combo.name}</strong>
                  <LinkTag tag={tagOfLink(item.combo, standings)} />
                  <button type="button" className={`btn-main ${styles.edit}`} aria-label={`Save ${item.combo.name}`} onClick={() => links.saveFound(item)}>Save</button>
                </header>
                <p className={styles.guess}>{item.combo.columns.map((part) => part.cards[0].name).join(" + ")}</p>
                <Also combo={item.combo} />
                <SourceLink href={item.about.url} says="Steps on" />
              </article>
            ))}
          </div>
        </section>
      )}
      {view === "list" && ready.length > 0 && <Section title="In this deck" rows={ready} standings={standings} links={links} onAdd={onAdd} />}
      {view === "list" && started.length > 0 && <Section title="Started" rows={started} standings={standings} links={links} onAdd={onAdd} />}
      {view === "list" && suggestions.list.length > 0 && (
        <section className={styles.section}>
          <h3 className={styles.heading}>Potential synergies</h3>
          <p className={styles.note}>Worked out from the marks on your cards, and they can be wrong.</p>
          <div className={styles.grid}>
            {suggestions.list.map((item) => (
              <article key={item.id} className={styles.combo}>
                <header className={styles.comboHead}>
                  <strong data-kind={kindOf(item.combo)}>{item.combo.name}</strong>
                  <LinkTag tag={tagOfLink(item.combo, standings)} />
                  {item.into && <span>New cards</span>}
                  <button type="button" className={`btn-action ${styles.edit}`} aria-label={`Hide ${item.combo.name}`} onClick={() => links.hide(item)}>Hide</button>
                  <button
                    type="button"
                    className={`btn-main ${styles.edit}`}
                    aria-label={`Keep ${item.combo.name}`}
                    onClick={() => links.keep(item)}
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

function Section({ title, rows, standings, links, onAdd }: Omit<Props, "deckId"> & { title: string; rows: DeckLink[]; standings: Standings }) {
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{title}</h3>
      <div className={styles.grid}>
        {rows.map((link) => (
          <article key={link.combo.id} className={styles.combo}>
            <header className={styles.comboHead}>
              <strong data-kind={kindOf(link.combo)}>{link.combo.name || "Untitled"}</strong>
              <LinkTag tag={tagOfLink(link.combo, standings)} />
              <span>{link.ready ? "Ready" : `${link.have} of ${link.need}`}</span>
              <button type="button" className={`btn-action ${styles.edit}`} aria-label={`Edit ${link.combo.name}`} onClick={() => links.edit(link.combo.id)}>
                Edit
              </button>
            </header>
            <Also combo={link.combo} />
            {!link.ready && partsAreIn(link) && <p className={styles.clash}>The cards in this deck don’t all work together.</p>}
            {link.parts.map((part, i) => (
              <Part key={part.id} part={part} first={i === 0} fits={links.fits} onAdd={onAdd} />
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}

const Also = ({ combo }: { combo: ComboLock }) => (payoffsOf(combo).length ? <p className={styles.note}>Also gives {payoffsOf(combo).join(", ")}</p> : null);

function Part({ part, first, fits, onAdd }: {
  part: LinkPart;
  first: boolean;
  fits: (card: ComboCard) => boolean;
  onAdd: (card: ComboCard) => void;
}) {
  const many = part.choices.length > 1;
  const grouped = many && part.choices.some((choice) => choice.length > 1);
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
          {part.choices.flatMap((choice, at) => choice.map(({ card, inDeck, helps }, i) => (
            <li key={card.oracle_id} className={inDeck ? styles.in : styles.missing} data-together={(many && choice.length > 1) || undefined}>
              {i > 0 ? <b data-op="all">and</b> : at > 0 && grouped && <b>or</b>}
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
          )))}
        </ul>
      </div>
    </>
  );
}
