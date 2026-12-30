import { useId, useState } from "react";
import { themeName, themeNamed } from "../lib/comboPlan";
import type { ComboLock } from "../lib/combos";
import { PICKABLE } from "../lib/suggest";
import styles from "./ComboMarks.module.css";

type Side = "gains" | "feeds";

type Props = {
  combo: ComboLock;
  onUpdate: (change: (combo: ComboLock) => ComboLock) => void;
  /** What its cards suggest, until the person says. */
  guess?: Record<Side, string[]>;
};

const SIDES: { side: Side; title: string; hint: string }[] = [
  { side: "gains", title: "Gains from", hint: "Cards that do these help it happen" },
  { side: "feeds", title: "Feeds", hint: "Cards that reward these get better once it happens" },
];

/** What a combo feeds and gains from, in the same words as the marks on cards. Saved with the combo. */
export function ComboMarks({ combo, onUpdate, guess }: Props) {
  return (
    <div className={styles.marks}>
      {SIDES.map((item) => (
        <OneSide key={item.side} {...item} name={combo.name} set={combo[item.side]} guess={guess?.[item.side] ?? []} onSet={(next) => onUpdate((now) => ({ ...now, [item.side]: next }))} />
      ))}
    </div>
  );
}

function OneSide({ side, title, hint, name, set, guess, onSet }: (typeof SIDES)[number] & { name: string; set?: string[]; guess: string[]; onSet: (next: string[] | undefined) => void }) {
  const [text, setText] = useState("");
  const list = useId();
  const ids = set ?? guess;
  function look(next: string, enter: boolean) {
    const id = themeNamed(next, enter);
    setText(id ? "" : next);
    if (id && !ids.includes(id)) onSet([...ids, id]);
  }
  return (
    <section className={styles.side}>
      <h4>{title}</h4>
      <p>{hint}{!set && guess.length > 0 && ". Guessed from its cards until you change it"}</p>
      <div className={styles.row}>
        {ids.map((id) => (
          <span key={id} className={styles.mark} data-guess={!set || undefined}>
            {themeName(id)}
            <button type="button" className="btn-icon" aria-label={`Remove ${themeName(id)}`} onClick={() => onSet(ids.filter((item) => item !== id))}>×</button>
          </span>
        ))}
        <input
          value={text}
          list={list}
          placeholder="Add a mechanic"
          aria-label={`${title}, for ${name}`}
          data-side={side}
          onChange={(e) => look(e.target.value, false)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            look(text, true);
          }}
        />
        <datalist id={list}>{PICKABLE.map((theme) => <option key={theme.id} value={theme.name} />)}</datalist>
        {set && guess.length > 0 && <button type="button" className={`btn-menu ${styles.reset}`} onClick={() => onSet(undefined)}>Back to the guess</button>}
      </div>
    </section>
  );
}
