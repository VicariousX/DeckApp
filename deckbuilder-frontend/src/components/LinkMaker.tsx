import { Fragment, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { choicesOf, type ComboCard, type ComboOutcome } from "../lib/combos";
import {
  addPayoffs, addToDraft, draftHas, draftKind, draftNeeds, draftOutcome, OUTCOMES, payoffKey, PAYOFFS, removeFromDraft, RESULTS, ROLES, type DraftPart, type LinkDraft,
} from "../lib/links";
import { Button } from "./Button";
import { LinkArt } from "./LinkArt";
import { LinkCardField } from "./LinkCardField";
import styles from "./LinkMaker.module.css";

type Props = {
  draft: LinkDraft;
  onChange: (change: (draft: LinkDraft) => LinkDraft) => void;
  onSave: () => void;
  onClose: () => void;
  /** How cards get in here, besides typing. */
  hint?: string;
  /** Cards offered first while typing, such as the ones in the open deck. */
  nearby?: ComboCard[];
  nearbyNote?: string;
  /** Inside another panel, which brings the frame and the scrolling. */
  embed?: boolean;
};

const MEANS = {
  combo: "Wins the game, or repeats for as much as you want, every time. If it needs luck, it’s a synergy.",
  synergy: "One card benefits from another.",
};
const COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** Makes or changes a link: the cards, what each does, and what happens when they meet. */
export function LinkMaker({ draft, onChange, onSave, onClose, hint, nearby = [], nearbyNote, embed }: Props) {
  const resultId = useId();
  const needs = draftNeeds(draft);
  const kind = draftKind(draft);
  const outcome = draftOutcome(draft);
  // Until a kind is picked, any result can be, and picks the kind.
  const results = draft.kind ? RESULTS[draft.kind] : [...RESULTS.combo, ...RESULTS.synergy];
  const title = draft.editing ? "Edit link" : "New link";
  const swap = draft.parts.find((part) => part.id === draft.swapFor);
  const beside = draft.parts.flatMap((part) => part.cards).find((card) => card.oracle_id.toLowerCase() === draft.joinTo);
  const panel = useRef<HTMLElement>(null);

  // The panel starts below the page's header and sticks once that has scrolled away.
  // Its height follows, so the save button never ends up under the edge of the window.
  useEffect(() => {
    const el = panel.current;
    const frame = el?.parentElement;
    if (!el || !frame) return;
    const measure = () => el.style.setProperty("--maker-from", `${Math.max(0, Math.round(frame.getBoundingClientRect().top))}px`);
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <aside ref={panel} className={styles.maker} data-web-cover="" data-embed={embed || undefined} aria-label={title}>
      <header className={styles.head}>
        <h2>{title}</h2>
        {hint && <span className={styles.hint}>{hint}</span>}
        <button type="button" className={`btn-icon ${styles.close}`} aria-label="Close" onClick={onClose}>×</button>
      </header>

      <div className={styles.parts}>
        {draft.parts.map((part) => (
          <div key={part.id} className={styles.step}>
            <Part
              part={part}
              swapping={part.id === draft.swapFor}
              onRole={(role) =>
                onChange((now) => ({ ...now, parts: now.parts.map((item) => (item.id === part.id ? { ...item, role } : item)) }))
              }
              joining={draft.joinTo}
              onSwap={() => onChange((now) => ({ ...now, joinTo: null, swapFor: now.swapFor === part.id ? null : part.id }))}
              onJoin={(oracle) => onChange((now) => ({ ...now, swapFor: null, joinTo: now.joinTo === oracle ? null : oracle }))}
              onRemove={(card) => onChange((now) => removeFromDraft(now, part.id, card.oracle_id.toLowerCase()))}
            />
            <span className={styles.plus}>and</span>
          </div>
        ))}
        <LinkCardField
          key={draft.joinTo ?? draft.swapFor ?? "next"}
          label={beside ? `Needed with ${beside.name}` : swap ? `Or, instead of ${choicesOf(swap).length > 1 ? "these" : swap.cards[0].name}` : draft.parts.length ? "Next card" : "First card"}
          focusFirst={Boolean(swap || beside)}
          nearby={nearby}
          nearbyNote={nearbyNote}
          refuse={(card) => (draftHas(draft, card.oracle_id.toLowerCase()) ? `${card.name} is already in this link.` : "")}
          onPick={(card) => onChange((now) => addToDraft(now, card))}
        />
      </div>

      <section className={styles.result} data-kind={kind}>
        <div className={styles.resultHead}>
          <label htmlFor={resultId}>What happens?</label>
          <div className={`btn-group ${styles.kinds}`} role="group" aria-label="Kind">
            {(["combo", "synergy"] as const).map((id) => (
              <button
                key={id}
                type="button"
                className="btn-choice"
                aria-pressed={kind === id}
                onClick={() => onChange((now) => ({ ...now, kind: id }))}
              >
                {id === "combo" ? "Combo" : "Synergy"}
              </button>
            ))}
          </div>
        </div>
        <p className={styles.means}>{MEANS[kind]}</p>
        {kind === "combo" && (
          <div className={`btn-group ${styles.kinds} ${styles.ends}`} role="group" aria-label="How it ends">
            {(Object.keys(OUTCOMES) as ComboOutcome[]).map((id) => (
              <button
                key={id}
                type="button"
                className="btn-choice"
                aria-pressed={outcome === id}
                onClick={() => onChange((now) => ({ ...now, kind: "combo", outcome: id }))}
              >
                {OUTCOMES[id]}
              </button>
            ))}
          </div>
        )}
        <input
          id={resultId}
          className={styles.field}
          value={draft.result}
          placeholder={draft.kind === "synergy" ? "Draws cards, makes mana…" : "Infinite mana, draws cards…"}
          autoComplete="off"
          onChange={(e) => {
            const result = e.target.value;
            onChange((now) => ({ ...now, result }));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !needs) onSave();
          }}
        />
        <div className={styles.picks}>
          {results.map((result) => (
            <button
              key={result}
              type="button"
              className="btn-choice"
              aria-pressed={draft.result === result}
              onClick={() => onChange((now) => ({ ...now, result }))}
            >
              {result}
            </button>
          ))}
        </div>
        {kind === "combo" && <PayoffField name={draft.result} payoffs={draft.payoffs} onChange={(payoffs) => onChange((now) => ({ ...now, payoffs }))} />}
      </section>

      <footer className={styles.foot}>
        <span role="status">{needs}</span>
        <Button kind="main" className={styles.save} disabled={Boolean(needs)} onClick={onSave}>Save link</Button>
      </footer>
    </aside>
  );
}

/** What else the combo gives. The usual ones are a click away, and any can be written. */
function PayoffField({ name, payoffs, onChange }: { name: string; payoffs: string[]; onChange: (payoffs: string[]) => void }) {
  const [text, setText] = useState("");
  const same = (a: string, b: string) => payoffKey(a) === payoffKey(b);
  const choices = [...payoffs, ...PAYOFFS.filter((item) => !payoffs.some((had) => same(had, item)))].filter((item) => !same(item, name));
  const add = () => {
    onChange(addPayoffs(payoffs, [text], name));
    setText("");
  };
  return (
    <div className={styles.result} role="group" aria-label="Also gives">
      <label className={styles.also}>
        Also gives
        <input className={styles.field} value={text} placeholder="Another payoff" autoComplete="off" onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() && add()} onKeyDown={(e) => e.key === "Enter" && add()} />
      </label>
      <div className={styles.picks}>
        {choices.map((item) => {
          const on = payoffs.some((had) => same(had, item));
          return (
            <button key={item} type="button" className="btn-choice" aria-pressed={on} onClick={() => onChange(on ? payoffs.filter((had) => !same(had, item)) : [...payoffs, item])}>{item}</button>
          );
        })}
      </div>
    </div>
  );
}

function Part({ part, swapping, joining, onRole, onSwap, onJoin, onRemove }: {
  part: DraftPart;
  swapping: boolean;
  /** The card whose companion is being picked. */
  joining: string | null;
  onJoin: (oracle: string) => void;
  onRole: (role: string) => void;
  onSwap: () => void;
  onRemove: (card: ComboCard) => void;
}) {
  const choices = choicesOf(part);
  const many = choices.length > 1;
  return (
    <section className={styles.part} data-many={many || undefined} data-swapping={swapping || undefined}>
      {many && <p className={styles.oneOf}>One of these {COUNT[choices.length] ?? choices.length}</p>}
      {choices.map((choice, at) => {
        const last = choice[choice.length - 1];
        const on = choice.some((card) => card.oracle_id.toLowerCase() === joining);
        return (
          <Fragment key={choice[0].oracle_id}>
            {at > 0 && <p className={styles.or}>or</p>}
            <div className={styles.choice} data-together={choice.length > 1 || undefined} data-joining={on || undefined}>
              {choice.map((card, i) => (
                <div key={card.oracle_id} className={styles.card}>
                  {i > 0 && <small>and</small>}
                  <LinkArt card={card} className={styles.art} />
                  <strong>{card.name}</strong>
                  {many && card === last && (
                    <button type="button" className={`btn-action ${styles.join}`} aria-pressed={on} aria-label={`Add a card needed with ${card.name}`} title="Add a card that is needed with this one" onClick={() => onJoin(card.oracle_id.toLowerCase())}>
                      {on ? "Cancel" : "And…"}
                    </button>
                  )}
                  <button type="button" className={`btn-icon ${styles.out}`} aria-label={`Remove ${card.name}`} onClick={() => onRemove(card)}>×</button>
                </div>
              ))}
            </div>
          </Fragment>
        );
      })}
      <div className={styles.does}>
        <RoleField value={part.role} label={`Role of ${part.cards[0].name}`} onChange={onRole} />
        <button type="button" className={`btn-action ${styles.swap}`} aria-pressed={swapping} aria-label={swapping ? "Cancel" : `Add another choice beside ${part.cards[0].name}`} title="Add a card that does instead" onClick={onSwap}>
          {swapping ? "Cancel" : "Or…"}
        </button>
      </div>
    </section>
  );
}

/** Any role can be written. The usual ones are a click away. */
function RoleField({ value, label, onChange }: { value: string; label: string; onChange: (role: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [place, setPlace] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const query = value.trim().toLowerCase();
  const exact = ROLES.some((role) => role.toLowerCase() === query);
  const roles = exact ? ROLES : ROLES.filter((role) => role.toLowerCase().includes(query));

  function open() {
    const box = input.current?.getBoundingClientRect();
    if (!box) return;
    const under = window.innerHeight - box.bottom;
    const up = under < 220 && box.top > under;
    setPlace({
      left: box.left,
      width: Math.max(170, box.width),
      maxHeight: Math.min(260, (up ? box.top : under) - 14),
      ...(up ? { bottom: window.innerHeight - box.top + 6 } : { top: box.bottom + 6 }),
    });
  }

  const showing = place !== null;
  useEffect(() => {
    if (!showing) return;
    // Phones scroll the field into view and shrink the window for the keyboard, so the list follows it.
    window.addEventListener("scroll", open, true);
    window.addEventListener("resize", open);
    return () => {
      window.removeEventListener("scroll", open, true);
      window.removeEventListener("resize", open);
    };
  }, [showing]);

  return (
    <>
      <input
        ref={input}
        className={`${styles.field} ${styles.role}`}
        value={value}
        placeholder="Role (optional)"
        aria-label={label}
        autoComplete="off"
        data-own-escape={place ? "" : undefined}
        onFocus={open}
        onClick={open}
        onBlur={() => setPlace(null)}
        onChange={(e) => {
          onChange(e.target.value);
          open();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Enter") setPlace(null);
        }}
      />
      {place && roles.length > 0 && createPortal(
        // Marked as part of the modal it may be opened from, or phones could not scroll it there.
        <div data-modal-root="" style={{ display: "contents" }}><div className={styles.roles} style={place} role="group" aria-label="Roles" onMouseDown={(e) => e.preventDefault()}>
          {roles.map((role) => (
            <button
              key={role}
              type="button"
              className="btn-menu"
              tabIndex={-1}
              onClick={() => {
                onChange(role);
                setPlace(null);
              }}
            >
              {role}
            </button>
          ))}
        </div></div>,
        document.body
      )}
    </>
  );
}
