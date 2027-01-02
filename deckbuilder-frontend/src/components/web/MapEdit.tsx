import { useId, useMemo, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Grip, Pull } from "../../hooks/useCardPull";
import type { MapEditor } from "../../hooks/useMapEditor";
import type { ComboCard } from "../../lib/combos";
import { isFound } from "../../lib/confirmed";
import { kindOf, RESULTS } from "../../lib/links";
import { isSuggestion } from "../../lib/suggest";
import { stillNeeds } from "../../lib/web/edit";
import { shortName } from "../../lib/web/graph";
import { LinkArt } from "../LinkArt";
import { LinkCardField } from "../LinkCardField";
import { CardWords } from "./CardWords";
import styles from "./MapEdit.module.css";

const idOf = (card: ComboCard) => card.oracle_id.toLowerCase();

/** The cards at hand, to be dragged or tapped onto the map. */
export function MapTray({ cards, note, chosen, onChoose, onFind }: {
  cards: ComboCard[];
  /** Where they are from. */
  note: string;
  chosen: Grip | null;
  onChoose: (card: string) => void;
  /** A card that was looked up, which may not be among these. */
  onFind: (card: ComboCard) => void;
}) {
  const sorted = useMemo(() => [...cards].sort((a, b) => a.name.localeCompare(b.name)), [cards]);
  return (
    <aside className={styles.tray} aria-label="Cards to link">
      <LinkCardField label="Find any card" nearby={sorted} nearbyNote={note} refuse={() => ""} onPick={onFind} />
      <ul className={styles.cards}>
        {sorted.map((card) => {
          const id = idOf(card);
          return (
            <li key={id}>
              <button type="button" className="btn-menu" data-card={id} data-pull="" aria-pressed={chosen?.card === id && !chosen.from} onClick={() => onChoose(id)}>
                <LinkArt card={card} className={styles.art} />
                <span>{shortName(card.name)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/** What happens, written right on the bubble. */
export function BubbleHead({ editor, link }: { editor: MapEditor; link: string }) {
  const list = useId();
  const combo = editor.find(link);
  const name = combo?.name ?? "";
  const [text, setText] = useState(name);
  const [was, setWas] = useState(name);
  if (was !== name) {
    setWas(name);
    setText(name);
  }
  if (!combo) return null;
  const kind = isSuggestion(link) ? "suggested" : isFound(link) ? "confirmed" : name ? kindOf(combo) : "new";
  return (
    <div className={styles.head}>
      {isFound(link) ? <strong>{name}</strong> : (
        <>
          <input
            value={text}
            list={list}
            placeholder="What happens?"
            aria-label={name ? `What happens, now ${name}` : "What happens"}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
            onBlur={() => (text.trim() ? editor.rename(link, text) : setText(name))}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setText(name);
            }}
          />
          <datalist id={list}>{[...RESULTS.combo, ...RESULTS.synergy].map((item) => <option key={item} value={item} />)}</datalist>
        </>
      )}
      <span>{kind}</span>
    </div>
  );
}

/** What can be done with a whole bubble, and what it still needs. */
export function BubbleFoot({ editor, link, chosen, onPlace, onMore, onDelete, onSaveFound }: {
  editor: MapEditor;
  link: string;
  /** A card waits to be put somewhere. */
  chosen: { card: ComboCard; grip: Grip } | null;
  onPlace: (link: string) => void;
  onMore: (link: string) => void;
  onDelete: (link: string) => void;
  onSaveFound?: (link: string) => void;
}) {
  const combo = editor.find(link);
  if (!combo) return null;
  const first = combo.columns.find((part) => part.cards.length)?.cards[0];
  const plan = chosen && editor.plan(chosen.card, chosen.grip, { bubble: link, near: first && idOf(first) });
  const sketch = editor.isSketch(link);
  const saved = editor.isSaved(link);
  const needs = sketch ? stillNeeds(combo) : "";
  return (
    <div className={styles.foot}>
      {needs && <p role="status">{needs}{saved && ". Until then the saved one stays as it was"}</p>}
      {plan && !("blocked" in plan) && <button type="button" className={`btn-main ${styles.act}`} onClick={() => onPlace(link)}>{plan.says}</button>}
      {isSuggestion(link) ? (
        <>
          <button type="button" className={`btn-action ${styles.act}`} onClick={() => editor.accept(link)}>Keep</button>
          <button type="button" className={`btn-action ${styles.act}`} onClick={() => editor.hide(link)}>Hide</button>
        </>
      ) : isFound(link) ? (
        onSaveFound && <button type="button" className={`btn-action ${styles.act}`} onClick={() => onSaveFound(link)}>Save to my combos</button>
      ) : sketch ? (
        <button type="button" className={`btn-action ${styles.act}`} onClick={() => editor.drop(link)}>{saved ? "Back to saved" : "Discard"}</button>
      ) : (
        <>
          <button type="button" className={`btn-action ${styles.act}`} title="Roles, kind, payoffs and more" onClick={() => onMore(link)}>More…</button>
          <button type="button" className={`btn-action is-danger ${styles.act}`} onClick={() => onDelete(link)}>Delete</button>
        </>
      )}
    </div>
  );
}

/** Over the map while a card waits to be put somewhere. Everything a drag does can be done from here. */
export function ChosenBar({ card, from, onOut, onCancel }: { card: ComboCard; /** The link it is in, by name. */ from?: string; /** Starts a new link, or takes the card out of this one. */ onOut: () => void; onCancel: () => void }) {
  const [reading, setReading] = useState(false);
  return (
    <div className={styles.chosen} role="group" aria-label={`${card.name}, chosen`}>
      <div>
        <LinkArt card={card} className={styles.art} />
        <p><strong>{shortName(card.name)}</strong> Tap a card or a bubble to put it there.</p>
      </div>
      {reading && <div className={styles.words}><CardWords name={card.name} /></div>}
      <div>
        <button type="button" className={`btn-main ${styles.act}`} onClick={onOut}>{from === undefined ? "Start a new link" : `Take out of ${from || "this link"}`}</button>
        <button type="button" className={`btn-action ${styles.act}`} aria-expanded={reading} onClick={() => setReading(!reading)}>{reading ? "Hide text" : "Read"}</button>
        <button type="button" className={`btn-action ${styles.act}`} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** What was just done, with the way back. */
export function MapTold({ editor }: { editor: MapEditor }) {
  if (!editor.told) return null;
  return (
    <div className={styles.told} role="status">
      <span>{editor.told.says}</span>
      {editor.canTakeBack && <button type="button" className={`btn-action ${styles.act}`} onClick={editor.undo}>Undo</button>}
    </div>
  );
}

/** The place outside all bubbles. On a phone the bubbles leave hardly any room between them. */
export function OutZone({ children, over, low }: { children: ReactNode; over: boolean; /** From the tray, which is under the map on a phone. */ low: boolean }) {
  return <div className={styles.zone} data-over={over || undefined} data-low={low || undefined}>{children}</div>;
}

/** The card under the pointer, and what letting go does. */
export function PullGhost({ pull, card, ghost }: { pull: Pull; card: ComboCard; ghost: RefObject<HTMLDivElement | null> }) {
  const { plan } = pull;
  return createPortal(
    <div ref={ghost} className={styles.ghost} data-touch={pull.touch || undefined} style={{ transform: `translate(${pull.x}px, ${pull.y}px)` }} aria-hidden>
      <LinkArt card={card} className={styles.face} />
      {plan && <p data-blocked={"blocked" in plan || undefined}>{"blocked" in plan ? plan.blocked : plan.says}</p>}
    </div>,
    document.body
  );
}
