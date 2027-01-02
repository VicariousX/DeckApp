import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { CardSuggestion } from "../lib/scryfallApi";
import type { DeckBoard } from "../types/deck";
import { BOARD_ORDER, BOARD_SHORT } from "./boardNames";
import { Button } from "./Button";
import { DeckMenu, type DeckMenuControls } from "./DeckMenu";
import { DeckViewMenu, type DeckViewControls } from "./DeckViewMenu";
import { ManaCost } from "./ManaCost";
import { Waiting } from "./Waiting";
import type { PanelTab } from "./PanelTabs";
import page from "../pages/DeckBuilderPage.module.css";
import styles from "./DeckBar.module.css";

export type AddControls = {
  query: string;
  suggestions: CardSuggestion[];
  suggestOpen: boolean;
  wrapRef: RefObject<HTMLDivElement | null>;
  board: DeckBoard;
  searchOpen: boolean;
  tokenBusy: boolean;
  /** A lookup is on its way, so the field says so. */
  looking: boolean;
  /** The deck has no cards yet: the field starts out open where it is normally folded away. */
  startOpen: boolean;
  /** Goes up each time something on the page sends the person to this field. */
  focusCall: number;
  onQuery: (q: string) => void;
  onAdd: (name: string) => void;
  onPick: (card: CardSuggestion) => void;
  onSearch: (q: string) => void;
  onBoard: (board: DeckBoard) => void;
  onToggleSearch: () => void;
  onDrawers: () => void;
  onRefreshTokens: () => void;
};

type Props = {
  panel: PanelTab;
  /** Null for a visitor, who can look but not change anything. */
  add: AddControls | null;
  filter: string;
  onFilter: (filter: string) => void;
  view: DeckViewControls;
  deck: DeckMenuControls;
  /** Picking several cards at once. Left out where cards can't be changed. */
  picking?: { on: boolean; onToggle: () => void };
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
};

/** Narrower than this, the fields no longer fit in one row with the buttons. */
const ONE_ROW = 860;

/** Goes by the bar's own width, because the search panel takes room from it on desktop. */
function useNarrow() {
  const ref = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // Zero means it is not laid out, which says nothing about the room it has.
    const measure = () => setNarrow(el.clientWidth > 0 && el.clientWidth < ONE_ROW);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, narrow] as const;
}

/**
 * The deck page's tools, in one bar that stays at the top while the deck scrolls.
 * With room, the add and find fields are in the bar. Without, they open under it, one at a time.
 */
export function DeckBar({ panel, add, filter, onFilter, view, deck, picking, canUndo, canRedo, onUndo, onRedo }: Props) {
  const [bar, compact] = useNarrow();
  /** Undefined until the person opens or closes one, so an empty deck can show its add field. */
  const [picked, setDrawer] = useState<"add" | "find" | null | undefined>(undefined);
  const drawer = picked === undefined ? (add?.startOpen ? "add" : null) : picked;
  const listing = panel === "deck" || panel === "tokens";
  const toggle = (which: "add" | "find") => setDrawer(drawer === which ? null : which);
  const focusCall = add?.focusCall ?? 0;
  const answered = useRef(focusCall);

  useEffect(() => {
    if (focusCall === answered.current) return;
    answered.current = focusCall;
    setDrawer("add");
    // The field may only appear with this render.
    requestAnimationFrame(() => bar.current?.querySelector<HTMLInputElement>("[data-add-name]")?.focus());
  }, [focusCall, bar]);

  /** Adding from the folded field keeps it open, so an empty deck's field stays after its first card. */
  const adding = <T,>(act: (value: T) => void) => (value: T) => {
    if (compact) setDrawer("add");
    act(value);
  };
  const addTools = add && (
    <AddTools
      panel={panel}
      autoFocus={compact && picked === "add"}
      {...add}
      onAdd={adding(add.onAdd)}
      onPick={adding(add.onPick)}
    />
  );
  const find = <FindField filter={filter} onFilter={onFilter} autoFocus={compact} />;

  return (
    <div className={styles.bar} ref={bar} role="group" aria-label="Deck tools">
      <div className={styles.row}>
        {listing && !compact && addTools}
        {listing && !compact && find}
        {listing && compact && add && (
          <button type="button" className={styles.btn} aria-expanded={drawer === "add"} onClick={() => toggle("add")}>
            Add
          </button>
        )}
        {listing && compact && (
          <button type="button" className={styles.btn} aria-expanded={drawer === "find"} onClick={() => toggle("find")}>
            Find
            {filter && <span className={styles.dot} role="img" aria-label="Filter is on" />}
          </button>
        )}
        <div className={styles.end}>
          {picking && (
            <button
              type="button"
              className={styles.icon}
              aria-label="Select cards"
              title="Select cards"
              aria-pressed={picking.on}
              onClick={picking.onToggle}
            >
              <Ticked />
            </button>
          )}
          {listing && <DeckViewMenu {...view} />}
          <DeckMenu {...deck} />
          {deck.isOwner && (
            <>
              <button type="button" className={styles.icon} aria-label="Undo" title="Undo" disabled={!canUndo} onClick={onUndo}>
                <Arrow />
              </button>
              <button type="button" className={styles.icon} aria-label="Redo" title="Redo" disabled={!canRedo} onClick={onRedo}>
                <Arrow flip />
              </button>
            </>
          )}
        </div>
      </div>
      {listing && compact && drawer === "add" && add && <div className={styles.drawer}>{addTools}</div>}
      {listing && compact && drawer === "find" && <div className={styles.drawer}>{find}</div>}
    </div>
  );
}

function AddTools({
  panel, autoFocus, query, suggestions, suggestOpen, wrapRef, board, searchOpen, tokenBusy, looking,
  onQuery, onAdd, onPick, onSearch, onBoard, onToggleSearch, onDrawers, onRefreshTokens,
}: AddControls & { panel: PanelTab; autoFocus: boolean }) {
  const name = query.trim();
  const tokens = panel === "tokens";
  return (
    <>
      <div className={styles.addField} ref={wrapRef}>
        {!tokens && (
          <select className={styles.board} aria-label="Add to" value={board} onChange={(e) => onBoard(e.target.value as DeckBoard)}>
            {BOARD_ORDER.map((id) => (
              <option key={id} value={id}>{BOARD_SHORT[id]}</option>
            ))}
          </select>
        )}
        <input
          className={styles.input}
          value={query}
          data-add-name=""
          autoFocus={autoFocus}
          aria-label={tokens ? "Token name" : board === "commander" ? "Commander name" : "Card name"}
          placeholder={tokens ? "Token name…" : board === "commander" ? "Commander name…" : "Card name…"}
          autoComplete="off"
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            onAdd(name);
          }}
        />
        <Button type="button" kind="action" className={styles.submit} disabled={!name} onClick={() => onAdd(name)}>
          Add
        </Button>
        {looking && suggestions.length === 0 && (
          <div className={`${page.suggestList} ${styles.looking}`}>
            <Waiting label="Looking up cards…" />
          </div>
        )}
        {suggestOpen && suggestions.length > 0 && (
          <ul className={page.suggestList}>
            {suggestions.map((card) => (
              <li key={card.id || card.name}>
                <button
                  type="button"
                  className={`btn-menu ${page.suggestItem}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => (card.id ? onPick(card) : onAdd(card.name))}
                >
                  <span className={page.suggestMain}>
                    <ManaCost cost={card.mana_cost} size={14} />
                    <span>{card.name}</span>
                  </span>
                  {card.type_line ? <span className={page.suggestType}>{card.type_line}</span> : null}
                </button>
              </li>
            ))}
            {name.length >= 2 && (
              <li>
                <button
                  type="button"
                  className={`btn-menu ${page.suggestSearch}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSearch(name)}
                >
                  Search “{name}”
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
      <div className={styles.sources}>
        {tokens ? (
          <button type="button" className={styles.btn} disabled={tokenBusy} onClick={onRefreshTokens}>
            {tokenBusy ? "Refreshing…" : "Refresh"}
          </button>
        ) : (
          <>
            <button type="button" className={styles.btn} aria-expanded={searchOpen} onClick={onToggleSearch}>Search</button>
            <button type="button" className={styles.btn} onClick={onDrawers}>Drawers</button>
          </>
        )}
      </div>
    </>
  );
}

function FindField({ filter, onFilter, autoFocus }: { filter: string; onFilter: (filter: string) => void; autoFocus: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <div className={styles.find}>
      <input
        type="search"
        className={styles.input}
        placeholder="Find in this deck"
        aria-label="Find in this deck"
        value={filter}
        autoFocus={autoFocus}
        onChange={(e) => onFilter(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-describedby={focused ? "deck-filter-hint" : undefined}
      />
      {focused && (
        <p id="deck-filter-hint" className={page.filterHint}>
          {"Name, type, oracle, MV<=3, c:wu, id:bug"}
        </p>
      )}
    </div>
  );
}

function Ticked() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="14" height="14" rx="2.5" />
      <path d="m7 14 2.5 2.5L14 12M8 3h10.5A2.5 2.5 0 0 1 21 5.5V16" />
    </svg>
  );
}

function Arrow({ flip = false }: { flip?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}
