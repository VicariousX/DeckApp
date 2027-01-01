import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { choicesOf, comboCardFrom, type ComboCard, type ComboLock } from "../../lib/combos";
import { applyDraft, cardsIn, draftOf, hasCard, joinDraft, kindOf, newDraft, payoffsOf, roleOf, type LinkDraft } from "../../lib/links";
import { comboStore, useCombos } from "../../services/comboStore";
import type { ScryfallCard } from "../../types/scryfallCard";
import { LinkArt } from "../LinkArt";
import { LinkCardField } from "../LinkCardField";
import { LinkMaker } from "../LinkMaker";
import { WorksWith } from "../web/WorksWith";
import styles from "./LinksTab.module.css";

const idOf = (card: ComboCard) => card.oracle_id.toLowerCase();

/**
 * The combos and synergies a card is in, and a way into more. Looking up a card it works with shows
 * what that one already does, so this card can join as a swap instead of making the same link twice.
 */
export function LinksTab({ card, onLeave }: { card: ScryfallCard | null; onLeave?: () => void }) {
  if (!card) return <p className={styles.quiet}>Loading…</p>;
  // Beside a deck the panel stays while the cards change, and a half-made link belongs to its card.
  return <CardLinks key={card.oracle_id ?? card.id} card={comboCardFrom(card)} onLeave={onLeave} />;
}

function CardLinks({ card, onLeave }: { card: ComboCard; onLeave?: () => void }) {
  const { user } = useAuth();
  const store = comboStore(user?.id ?? null);
  const { combos, loaded, error } = useCombos(user?.id ?? null);
  const [partner, setPartner] = useState<ComboCard | null>(null);
  const [draft, setDraft] = useState<LinkDraft | null>(null);
  const [saved, setSaved] = useState("");
  const known = useMemo(() => cardsIn(combos), [combos]);
  const oracle = idOf(card);

  useEffect(() => {
    store.refresh();
  }, [store]);

  function save() {
    if (!draft) return;
    const current = combos.find((combo) => combo.id === draft.editing);
    const made = applyDraft(draft, current);
    if (current) store.update(current.id, (now) => applyDraft(draft, now));
    else store.add(made);
    setSaved(made.name);
    setDraft(null);
    setPartner(null);
  }

  function pickPartner(picked: ComboCard) {
    setSaved("");
    // Nothing to join, so the new link starts right away.
    if (!combos.some((combo) => hasCard(combo, idOf(picked)))) setDraft(newDraft([card, picked]));
    else setPartner(picked);
  }

  if (draft) {
    return (
      <LinkMaker
        embed
        draft={draft}
        onChange={(change) => setDraft((now) => now && change(now))}
        onSave={save}
        onClose={() => setDraft(null)}
        nearby={known}
        nearbyNote="In your links"
      />
    );
  }

  if (partner) {
    const theirs = combos.filter((combo) => hasCard(combo, idOf(partner)));
    return (
      <div className={styles.tab}>
        <header className={styles.partner}>
          <LinkArt card={partner} className={styles.art} />
          <h3>{partner.name} is already in {theirs.length === 1 ? "a link" : `${theirs.length} links`}</h3>
          <button type="button" className={`btn-icon ${styles.close}`} aria-label="Back" onClick={() => setPartner(null)}>×</button>
        </header>
        <p className={styles.quiet}>If {card.name} does the same job as a card in one of these, it can join as an “or”.</p>
        {theirs.map((combo) => (
          <LinkBlock key={combo.id} combo={combo} mark={idOf(partner)}>
            {hasCard(combo, oracle) ? (
              <p className={styles.quiet}>{card.name} is in this one.</p>
            ) : (
              <div className={styles.joins}>
                {combo.columns
                  .filter((column) => column.cards.length > 0 && !column.cards.some((item) => idOf(item) === idOf(partner)))
                  .map((column) => (
                    <button key={column.id} type="button" className={`btn-action ${styles.act}`} onClick={() => setDraft(joinDraft(combo, card, column.id))}>
                      Same job as {roleOf(column) && column.cards.length > 1 ? `the ${roleOf(column).toLowerCase()}` : column.cards[0].name}
                    </button>
                  ))}
                <button type="button" className={`btn-action ${styles.act}`} onClick={() => setDraft(joinDraft(combo, card, null))}>Add as another part</button>
              </div>
            )}
          </LinkBlock>
        ))}
        <section className={styles.fresh}>
          <p>Something else happens?</p>
          <button type="button" className={`btn-main ${styles.act}`} onClick={() => setDraft(newDraft([card, partner]))}>New link</button>
        </section>
      </div>
    );
  }

  const mine = combos.filter((combo) => hasCard(combo, oracle));
  return (
    <div className={styles.tab}>
      {saved && <p ref={(el) => el?.scrollIntoView?.({ block: "nearest" })} className={styles.saved} role="status">Saved “{saved}”.</p>}
      {mine.map((combo) => (
        <LinkBlock key={combo.id} combo={combo} mark={oracle} onEdit={() => setDraft(draftOf(combo))}>
          <WorksWith folded combo={combo} card={oracle} onUpdate={(change) => store.update(combo.id, change)} />
        </LinkBlock>
      ))}
      {!mine.length && (
        <p className={styles.quiet}>
          {loaded ? "Not in a combo or synergy yet." : error ? "Your links could not be loaded. Check your connection." : "Loading your links…"}
        </p>
      )}
      <LinkCardField
        label="Works with…"
        nearby={known}
        nearbyNote="In your links"
        refuse={(picked) => (idOf(picked) === oracle ? "That is this card." : "")}
        onPick={pickPartner}
      />
      <Link to="/combos" className={`btn-menu ${styles.all}`} onClick={onLeave}>All combos →</Link>
    </div>
  );
}

/** One link: what happens, and which cards do what. */
function LinkBlock({ combo, mark, onEdit, children }: { combo: ComboLock; mark: string; onEdit?: () => void; children?: ReactNode }) {
  return (
    <article className={styles.link}>
      <header>
        <strong data-kind={kindOf(combo)}>{combo.name || "Untitled"}</strong>
        <span>{kindOf(combo) === "combo" ? "Combo" : "Synergy"}</span>
        {onEdit && <button type="button" className={`btn-action ${styles.act}`} aria-label={`Edit ${combo.name}`} onClick={onEdit}>Edit</button>}
      </header>
      <ul>
        {combo.columns.filter((column) => column.cards.length > 0).map((column) => (
          <li key={column.id} data-many={column.cards.length > 1 || undefined}>
            <div>
              {choicesOf(column).flatMap((choice, at) => choice.map((item, i) => (
                <span key={item.oracle_id} className={styles.card} data-mark={idOf(item) === mark || undefined}>
                  {(i > 0 || at > 0) && <small>{i > 0 ? "and" : choice.length > 1 ? "or together" : "or"}</small>}
                  <LinkArt card={item} className={styles.tinyArt} />
                  {item.name}
                </span>
              )))}
            </div>
            <em>{roleOf(column)}</em>
            {column.note && <p>{column.note}</p>}
          </li>
        ))}
      </ul>
      {payoffsOf(combo).length > 0 && <p className={styles.quiet}>Also gives {payoffsOf(combo).join(", ")}</p>}
      {children}
    </article>
  );
}
