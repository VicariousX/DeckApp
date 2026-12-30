import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCardNameLookup } from "../hooks/useCardNames";
import { comboCardFrom, type ComboCard } from "../lib/combos";
import {
  addToDraft, draftHas, draftKind, draftNeeds, removeFromDraft, RESULTS, ROLES, type DraftPart, type LinkDraft,
} from "../lib/links";
import { fetchNamedCard } from "../lib/scryfallApi";
import { Button } from "./Button";
import { LinkArt } from "./LinkArt";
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
};

const COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** Makes or changes a link: the cards, what each does, and what happens when they meet. */
export function LinkMaker({ draft, onChange, onSave, onClose, hint, nearby = [] }: Props) {
  const resultId = useId();
  const needs = draftNeeds(draft);
  const kind = draftKind(draft);
  const title = draft.editing ? "Edit link" : "New link";
  const swap = draft.parts.find((part) => part.id === draft.swapFor);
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
    <aside ref={panel} className={styles.maker} data-web-cover="" aria-label={title}>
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
              onSwap={() => onChange((now) => ({ ...now, swapFor: now.swapFor === part.id ? null : part.id }))}
              onRemove={(card) => onChange((now) => removeFromDraft(now, part.id, card.oracle_id.toLowerCase()))}
            />
            <span className={styles.plus} aria-hidden>+</span>
          </div>
        ))}
        <AddCard
          key={draft.swapFor ?? "next"}
          label={swap ? `Swap for ${swap.cards[0].name}` : draft.parts.length ? "Next card" : "First card"}
          focusFirst={Boolean(swap)}
          draft={draft}
          nearby={nearby}
          onAdd={(card) => onChange((now) => addToDraft(now, card))}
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
        <input
          id={resultId}
          className={styles.field}
          value={draft.result}
          placeholder="Infinite mana, draws cards…"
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
          {RESULTS.map((result) => (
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
      </section>

      <footer className={styles.foot}>
        <span role="status">{needs}</span>
        <Button kind="main" className={styles.save} disabled={Boolean(needs)} onClick={onSave}>Save link</Button>
      </footer>
    </aside>
  );
}

function Part({ part, swapping, onRole, onSwap, onRemove }: {
  part: DraftPart;
  swapping: boolean;
  onRole: (role: string) => void;
  onSwap: () => void;
  onRemove: (card: ComboCard) => void;
}) {
  const many = part.cards.length > 1;
  return (
    <section className={styles.part} data-many={many || undefined} data-swapping={swapping || undefined}>
      {many && <p className={styles.oneOf}>One of these {COUNT[part.cards.length] ?? part.cards.length}</p>}
      {part.cards.map((card) => (
        <div key={card.oracle_id} className={styles.card}>
          <LinkArt card={card} className={styles.art} />
          <strong>{card.name}</strong>
          <button type="button" className={`btn-icon ${styles.out}`} aria-label={`Remove ${card.name}`} onClick={() => onRemove(card)}>×</button>
        </div>
      ))}
      <div className={styles.does}>
        <RoleField value={part.role} label={`Role of ${part.cards[0].name}`} onChange={onRole} />
        <button type="button" className={`btn-action ${styles.swap}`} aria-pressed={swapping} onClick={onSwap}>
          {swapping ? "Cancel swap" : "Add a swap"}
        </button>
      </div>
    </section>
  );
}

function AddCard({ label, focusFirst, draft, nearby, onAdd }: {
  label: string;
  focusFirst: boolean;
  draft: LinkDraft;
  nearby: ComboCard[];
  onAdd: (card: ComboCard) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { names, waiting } = useCardNameLookup(typed, 8);
  const query = typed.trim().toLowerCase();

  useEffect(() => {
    if (focusFirst) input.current?.focus();
  }, [focusFirst]);

  const here = query
    ? nearby.filter((card) => card.name.toLowerCase().includes(query) && !draftHas(draft, card.oracle_id.toLowerCase())).slice(0, 4)
    : [];
  const known = new Set(here.map((card) => card.name.toLowerCase()));
  const others = query ? names.filter((name) => !known.has(name.toLowerCase())).slice(0, 6 - here.length) : [];

  function put(card: ComboCard) {
    if (draftHas(draft, card.oracle_id.toLowerCase())) {
      setError(`${card.name} is already in this link.`);
      return;
    }
    setTyped("");
    setError("");
    onAdd(card);
    input.current?.focus();
  }

  async function look(name: string) {
    if (!name || busy) return;
    setBusy(true);
    setError("");
    const found = await fetchNamedCard(name);
    setBusy(false);
    if (found.card) put(comboCardFrom(found.card));
    else setError(found.error ?? "No card by that name.");
  }

  return (
    <section className={styles.add}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={input}
        className={styles.field}
        value={typed}
        placeholder="Card name"
        autoComplete="off"
        onChange={(e) => {
          setTyped(e.target.value);
          setError("");
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (here[0]) put(here[0]);
          else void look(others[0] ?? typed.trim());
        }}
      />
      {(here.length > 0 || others.length > 0) && (
        <ul className={styles.found}>
          {here.map((card) => (
            <li key={card.oracle_id}>
              <button type="button" className="btn-menu" disabled={busy} onClick={() => put(card)}>
                <LinkArt card={card} className={styles.tinyArt} />
                <span>{card.name}</span>
                <small>In deck</small>
              </button>
            </li>
          ))}
          {others.map((name) => (
            <li key={name}>
              <button type="button" className="btn-menu" disabled={busy} onClick={() => void look(name)}>
                <span>{name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(busy || error || (waiting && !here.length)) && (
        <p className={styles.note} role="status">{error || (busy ? "Adding…" : "Looking up names…")}</p>
      )}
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
        <div className={styles.roles} style={place} role="group" aria-label="Roles" onMouseDown={(e) => e.preventDefault()}>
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
        </div>,
        document.body
      )}
    </>
  );
}
