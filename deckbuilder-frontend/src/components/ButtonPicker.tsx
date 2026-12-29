import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { BUTTON_TYPES, LOGO_SHAPES, RESTS, type ButtonType } from "../theme/buttons";
import { onButtons } from "../theme/simple";
import { useTheme } from "../theme/ThemeProvider";
import { ColorRow, SlotRow } from "./ColorRow";
import { Logo } from "./Logo";
import styles from "./ButtonPicker.module.css";

type Option<T> = { id: T; label: string };

/** One of these. */
function OneOf<T extends string>({ label, items, value, onPick }: { label: string; items: Option<T>[]; value: T; onPick: (id: T) => void }) {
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

/** Any number of these together, or none. */
export function AnyOf<T extends string>({ label, items, value, onPick }: { label: string; items: Option<T>[]; value: T[]; onPick: (ids: T[]) => void }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <div className={styles.options} role="group" aria-label={`${label}, any number`}>
        {items.map((item) => {
          const on = value.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              data-choice
              className={`${styles.option} ${styles.many}`}
              aria-pressed={on}
              onClick={() => onPick(on ? value.filter((id) => id !== item.id) : [...value, item.id])}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const COG =
  "M19.14 12.94a7 7 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.2 7.2 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.58.22-1.12.54-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7 7 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.23.4.32.64.22l2.39-.96c.5.4 1.05.72 1.63.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.58-.22 1.12-.54 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5Z";

/** The top bar in miniature. */
function Bar({ children }: { children: ReactNode }) {
  return (
    <div className={styles.bar} data-chrome-bar="">
      <span className={`logo-plate logo-notch ${styles.logo}`}>
        <Logo />
      </span>
      {children}
    </div>
  );
}

/** The color of the bar and of the name, and the shape of the plate it stands on. */
export function BarPicker() {
  const { logoShape, setLogoShape, logoPair, setLogoPair } = useTheme();
  return (
    <div className={styles.root}>
      <div className={`${styles.sample} ${styles.barOnly}`} aria-hidden>
        <Bar>
          <span className={`btn-menu ${styles.button}`}>Search</span>
          <span className={`btn-menu is-selected ${styles.button}`}>My ▾</span>
          <span className={`btn-menu ${styles.button}`}>You</span>
        </Bar>
      </div>
      <div className={styles.settings}>
        <SlotRow slot="bar" />
        <SlotRow slot="deck" />
        <SlotRow slot="app" />
        <OneOf label="Logo shape" items={LOGO_SHAPES} value={logoShape} onPick={setLogoShape} />
        <label className={styles.show}>
          <input type="checkbox" checked={logoPair} onChange={(event) => setLogoPair(event.target.checked)} />
          When Deck or App needs an outline, outline both
        </label>
      </div>
    </div>
  );
}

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
      <Bar>
        {b("menu", "Search")}
        {b("menu", "My ▾", true)}
        {b("menu", "You")}
        {b("menu", <svg viewBox="0 0 24 24"><path fill="currentColor" d={COG} /></svg>)}
      </Bar>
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
          <span className={`btn-group ${styles.tabs}`}>
            {b("choice", "Main", true)}
            {b("choice", "Side")}
            {b("choice", "Maybe")}
          </span>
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
  const { buttonTypes, setButtonType, activeColors, themeScope } = useTheme();
  const [type, setType] = useState<ButtonType>("main");
  const [showing, setShowing] = useState(false);
  const about = BUTTON_TYPES.find((item) => item.id === type)!;
  const design = buttonTypes[type];
  const several = onButtons(themeScope) && activeColors.length > 1;
  const auto = { id: undefined, label: "Theme’s pick" };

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
        <label className={styles.show}>
          <input type="checkbox" checked={showing} onChange={(event) => setShowing(event.target.checked)} />
          Show the {about.label} buttons on this page
        </label>
        <p className={styles.hint}>{about.hint}</p>
        <OneOf label={about.lookLabel ?? "Look"} items={about.looks} value={design.look} onPick={(look) => setButtonType(type, { look })} />
        <AnyOf label={about.lookLabel ? "Its effects" : "Always"} items={RESTS} value={design.rest} onPick={(rest) => setButtonType(type, { rest })} />
        {several && <ColorRow label="Color" before={auto} value={design.color} onPick={(color) => setButtonType(type, { color })} />}
        <AnyOf
          label="On hover"
          // One color has nowhere to move to.
          items={about.hovers.filter((item) => item.id !== "moving" || several)}
          value={design.hover}
          onPick={(hover) => setButtonType(type, { hover })}
        />
        {several && design.hover.length > 0 && (
          <ColorRow label="Hover color" before={auto} value={design.over} onPick={(over) => setButtonType(type, { over })} />
        )}
        <p className={styles.touch}>
          {type === "menu" && several && "In the top bar, these take the color of the bar’s text. "}
          Pick as many effects as you like. Point at the sample to try the hover ones; phones have no mouse, so they don’t show them.
        </p>
      </div>
    </div>
  );
}
