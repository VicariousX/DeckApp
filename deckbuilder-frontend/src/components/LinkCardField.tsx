import { useEffect, useId, useRef, useState } from "react";
import { useCardNameLookup } from "../hooks/useCardNames";
import { comboCardFrom, type ComboCard } from "../lib/combos";
import { fetchNamedCard } from "../lib/scryfallApi";
import { LinkArt } from "./LinkArt";
import styles from "./LinkMaker.module.css";

/** Finds a card by name. The ones close at hand come first. */
export function LinkCardField({ label, focusFirst = false, nearby = [], nearbyNote = "In deck", refuse, onPick }: {
  label: string;
  focusFirst?: boolean;
  nearby?: ComboCard[];
  /** Why the nearby ones are offered. */
  nearbyNote?: string;
  /** Says why a card can't be picked, or "" when it can. */
  refuse: (card: ComboCard) => string;
  onPick: (card: ComboCard) => void;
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

  const here = query ? nearby.filter((card) => card.name.toLowerCase().includes(query) && !refuse(card)).slice(0, 4) : [];
  const known = new Set(here.map((card) => card.name.toLowerCase()));
  const others = query ? names.filter((name) => !known.has(name.toLowerCase())).slice(0, 6 - here.length) : [];

  function put(card: ComboCard) {
    const no = refuse(card);
    if (no) return setError(no);
    setTyped("");
    setError("");
    onPick(card);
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
                <small>{nearbyNote}</small>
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
        <p className={styles.note} role="status">{error || (busy ? "Finding the card…" : "Looking up names…")}</p>
      )}
    </section>
  );
}
