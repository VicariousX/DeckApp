import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { BUTTON_TYPES, CORNERS, HOVERS, looksOf, type ButtonType } from "../theme/buttons";
import { useTheme } from "../theme/ThemeProvider";
import styles from "./ButtonPicker.module.css";

function Row<T extends string>({ label, items, value, onPick }: { label: string; items: { id: T; label: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <div className={styles.options} role="group" aria-label={label}>
        {items.map((item) => (
          <button key={item.id} type="button" data-choice className={styles.option} aria-pressed={item.id === value} onClick={() => onPick(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CornerPicker() {
  const { corners, setCorners } = useTheme();
  return <Row label="Corners" items={CORNERS} value={corners} onPick={setCorners} />;
}

const COG =
  "M19.14 12.94a7 7 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.2 7.2 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.58.22-1.12.54-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7 7 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.23.4.32.64.22l2.39-.96c.5.4 1.05.72 1.63.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.58-.22 1.12-.54 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5Z";

/** A deck page in miniature, made of the site's real button classes, so it looks and hovers as the site does. */
function Sample({ type, onPick }: { type: ButtonType; onPick: (type: ButtonType) => void }) {
  const b = (kind: ButtonType, label: ReactNode, on = false) => (
    <span data-type={kind} className={`btn-${kind}${on ? " is-selected" : ""} ${styles.button}`}>
      {label}
    </span>
  );
  function pick(event: MouseEvent) {
    const hit = (event.target as Element).closest<HTMLElement>("[data-type]");
    if (hit) onPick(hit.dataset.type as ButtonType);
  }
  return (
    <div className={styles.sample} data-lit={type} aria-hidden onClick={pick}>
      <div className={styles.bar} data-chrome-bar="">
        <b>DeckApp</b>
        {b("menu", "Search")}
        {b("menu", "My ▾", true)}
        {b("menu", "You")}
        {b("menu", <svg viewBox="0 0 24 24"><path fill="currentColor" d={COG} /></svg>)}
      </div>
      <div className={styles.screen}>
        <div className={styles.line}>
          {b("menu", "← My decks")}
          <span className={styles.end}>{b("icon", "↶")}{b("icon", "⋯")}</span>
        </div>
        <div className={styles.line}>
          <strong>Sample deck</strong>
          <span className={styles.end}>{b("action", "Export")}{b("main", "Play")}</span>
        </div>
        <div className={styles.line}>
          {b("choice", "Main", true)}
          {b("choice", "Side")}
          {b("choice", "Maybe")}
        </div>
        <div className={styles.card}>
          <span>Sol Ring</span>
          <span className={styles.end}>{b("icon", "−")}1{b("icon", "+")}</span>
        </div>
      </div>
    </div>
  );
}

/** One type of button at a time: what it is for, how it looks, and what it does under the mouse. */
export function ButtonPicker() {
  const { buttonTypes, setButtonType } = useTheme();
  const [type, setType] = useState<ButtonType>("main");
  const [showing, setShowing] = useState(false);
  const about = BUTTON_TYPES.find((item) => item.id === type)!;

  useEffect(() => {
    if (!showing) return;
    const root = document.documentElement;
    root.dataset.show = type;
    return () => {
      delete root.dataset.show;
    };
  }, [showing, type]);

  return (
    <div className={styles.root}>
      <Sample type={type} onPick={setType} />
      <div className={styles.settings}>
        <div className={styles.options} role="group" aria-label="Type of button">
          {BUTTON_TYPES.map((item) => (
            <button key={item.id} type="button" data-choice className={styles.option} aria-pressed={item.id === type} onClick={() => setType(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <p className={styles.hint}>{about.hint}</p>
        <Row
          label={about.lookLabel ?? "Look"}
          items={looksOf(type)}
          value={buttonTypes[type].look}
          onPick={(look) => setButtonType(type, { look } as never)}
        />
        <Row label="On hover" items={HOVERS} value={buttonTypes[type].hover} onPick={(hover) => setButtonType(type, { hover } as never)} />
        <p className={styles.touch}>Point at the sample to try it. Phones have no mouse, so they don’t show it.</p>
        <label className={styles.show}>
          <input type="checkbox" checked={showing} onChange={(event) => setShowing(event.target.checked)} />
          Show the {about.label} buttons on this page
        </label>
      </div>
    </div>
  );
}
