import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CardSearch } from "../CardSearch";
import { AdvancedSearch } from "./AdvancedSearch";
import { SimpleSearchForm } from "./SimpleSearchForm";
import { SearchResultsPanel } from "./SearchResultsPanel";
import { BoardPills } from "../BoardPills";
import type { ScryfallCard } from "../../types/scryfallCard";
import type { DeckBoard } from "../../types/deck";
import type { SimpleState } from "../../lib/search/simpleQuery";
import { useDockWidth } from "../../hooks/useDockWidth";
import { useIsMobile } from "../../hooks/useIsMobile";
import { BottomSheet } from "../BottomSheet";
import { FlowPanel } from "../../layout/FlowPanel";
import { SEARCH_MODES } from "../../lib/search/modes";
import styles from "./DeckSearchDock.module.css";

export type SearchKind = "simple" | "standard" | "advanced";

const MODES = SEARCH_MODES.filter((mode): mode is Extract<typeof mode, { id: SearchKind }> => mode.id !== "explore" && mode.id !== "marks");

/** At this width and below there is no room beside the deck, so search fills the screen. */
const SHEET_WIDTH = 900;

type Tab = {
  id: string;
  mode: SearchKind;
  query: string;
  /** Filters are showing. A search folds them away to make room for its results. */
  editing: boolean;
};

function newTab(mode: SearchKind): Tab {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, mode, query: "", editing: true };
}

export function DeckSearchToggle({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.cycleBtn} ${styles.searchOpenBtn}`}
      onClick={onToggle}
    >
      {open ? "Close" : "Search"}
    </button>
  );
}

/** Keeps a fixed panel under the page header, which scrolls away with the page. */
function useBelowHeader(on: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!on) return;
    function place() {
      const top = document.querySelector("main")?.getBoundingClientRect().top ?? 0;
      if (ref.current) ref.current.style.top = `${Math.max(0, top)}px`;
    }
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [on]);
  return ref;
}

export function DeckSearchDock({
  open,
  onAddCard,
  onClose,
  countInDeck,
  onUndoAdd,
  seedQuery,
  externalQuery,
  target,
}: {
  open: boolean;
  onAddCard: (card: ScryfallCard) => void;
  onClose: () => void;
  countInDeck?: (card: ScryfallCard) => number;
  onUndoAdd?: (card: ScryfallCard) => void;
  /** Prefill for formats that care about color identity. */
  seedQuery?: string;
  /** A search started from the deck's name field. */
  externalQuery?: { q: string; n: number } | null;
  /** Where added cards go. Left out where there is only one place, such as a drawer. */
  target?: { boards: { id: DeckBoard }[]; board: DeckBoard; onBoard: (board: DeckBoard) => void };
}) {
  const asSheet = useIsMobile(SHEET_WIDTH);
  const [tabs, setTabs] = useState<Tab[]>(() => [newTab("simple")]);
  const [activeId, setActiveId] = useState(tabs[0].id);
  /** Simple filters by tab, so they survive switching tabs or modes and closing the dock. */
  const [drafts] = useState(() => new Map<string, SimpleState>());
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const scroller = useRef<HTMLDivElement>(null);
  const beside = open && !asSheet;
  const dock = useBelowHeader(beside);
  const resizer = useDockWidth(beside);

  useEffect(() => {
    if (!beside) return;
    document.body.classList.add("deck-search-dock");
    return () => document.body.classList.remove("deck-search-dock");
  }, [beside]);

  function patchActive(next: Partial<Tab>) {
    setTabs((list) => list.map((t) => (t.id === active.id ? { ...t, ...next } : t)));
  }

  useEffect(() => {
    if (externalQuery?.q) patchActive({ mode: "standard", query: externalQuery.q, editing: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQuery?.n]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [active.id, active.query, active.editing]);

  if (!open) return null;

  function runQuery(q: string) {
    const query = q.trim();
    if (query) patchActive({ query, editing: false });
  }

  function addTab() {
    const tab = newTab(active.mode);
    setTabs((list) => [...list, tab]);
    setActiveId(tab.id);
  }

  function closeTab(id: string) {
    const at = tabs.findIndex((t) => t.id === id);
    const next = tabs.filter((t) => t.id !== id);
    drafts.delete(id);
    setTabs(next);
    if (id === active.id) setActiveId(next[Math.max(0, at - 1)].id);
  }

  // The name field is one line, so it never needs folding away.
  const folded = Boolean(active.query) && !active.editing && active.mode !== "standard";

  const content = (
    <div className={styles.column}>
      <div className={styles.bar}>
        <div className={styles.modes} role="group" aria-label="Search mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="btn-choice"
              aria-pressed={active.mode === m.id}
              onClick={() => patchActive({ mode: m.id, editing: true })}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button type="button" className={styles.tabAdd} onClick={addTab} aria-label="New search tab" title="New search tab">
          +
        </button>
      </div>
      {tabs.length > 1 && (
        <div className={styles.tabs} role="group" aria-label="Search tabs">
          {tabs.map((t, i) => (
            <span key={t.id} className={t.id === active.id ? `${styles.tab} ${styles.tabOn}` : styles.tab}>
              <button className="btn-choice" type="button" aria-pressed={t.id === active.id} onClick={() => setActiveId(t.id)}>
                {t.query || `Search ${i + 1}`}
              </button>
              <button className="btn-icon" type="button" aria-label={`Close ${t.query || `search ${i + 1}`}`} onClick={() => closeTab(t.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className={styles.scroll} ref={scroller}>
        {folded ? (
          <div className={styles.summary}>
            <code>{active.query}</code>
            <button type="button" className={styles.edit} onClick={() => patchActive({ editing: true })}>
              Edit search
            </button>
          </div>
        ) : (
          <FlowPanel id={active.mode} order={MODES.map((m) => m.id)} kind="mode">
            {active.mode === "advanced" ? (
              <AdvancedSearch
                key={active.id}
                compact
                initialQuery={active.query}
                inDeck
                commanderIdentity={seedQuery}
                onSearch={runQuery}
              />
            ) : active.mode === "standard" ? (
              <CardSearch
                key={active.id}
                compact
                mode="standard"
                inDeck
                initialQuery={active.query}
                commanderIdentity={seedQuery}
                onSearch={runQuery}
              />
            ) : (
              <SimpleSearchForm
                key={active.id}
                compact
                initial={drafts.get(active.id)}
                onDraft={(state) => drafts.set(active.id, state)}
                commanderIdentity={seedQuery}
                onSearch={runQuery}
              />
            )}
          </FlowPanel>
        )}
        {active.query && (folded || active.mode === "standard") && (
          <>
            {target && (
              <div className={styles.target}>
                <span>Add to</span>
                <BoardPills boards={target.boards} value={target.board} onChange={target.onBoard} />
              </div>
            )}
            <SearchResultsPanel
              key={active.id}
              query={active.query}
              onAddToDeck={onAddCard}
              countInDeck={countInDeck}
              onUndoAdd={onUndoAdd}
            />
          </>
        )}
      </div>
    </div>
  );

  if (asSheet) {
    return (
      <BottomSheet open full onClose={onClose} title="Search" bodyClassName={styles.sheetBody}>
        {content}
      </BottomSheet>
    );
  }

  return createPortal(
    <aside className={styles.dock} ref={dock} aria-label="Card search">
      <div className={styles.resizer} {...resizer} />
      <header className={styles.head}>
        <h2>Search</h2>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Close search">
          ×
        </button>
      </header>
      {content}
    </aside>,
    document.body
  );
}
