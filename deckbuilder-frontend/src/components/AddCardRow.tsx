import type { RefObject } from "react";
import { DeckSearchToggle } from "./search/DeckSearchDock";
import { Button } from "./Button";
import { ManaCost } from "./ManaCost";
import type { DeckBoard } from "../types/deck";
import type { CardSuggestion } from "../lib/scryfallApi";
import type { PanelTab } from "./PanelTabs";
import styles from "../pages/DeckBuilderPage.module.css";

const BOARD_SHORT: Record<DeckBoard, string> = {
  commander: "Cmd",
  main: "Main",
  side: "Side",
  maybe: "Maybe",
};

const BOARD_ORDER: DeckBoard[] = ["main", "side", "maybe", "commander"];

type Board = { id: DeckBoard; label: string };

type Props = {
  panel: PanelTab;
  query: string;
  suggestions: CardSuggestion[];
  suggestOpen: boolean;
  tokenBusy: boolean;
  boards: Board[];
  addTargetBoard: DeckBoard;
  searchOpen: boolean;
  wrapRef: RefObject<HTMLDivElement | null>;
  onQuery: (q: string) => void;
  onAdd: (name: string) => void;
  onPick: (card: CardSuggestion) => void;
  onSearch: (q: string) => void;
  onSelectBoard: (b: DeckBoard) => void;
  onToggleSearch: () => void;
  onRefreshTokens: () => void;
};

export function AddCardRow({
  panel, query, suggestions, suggestOpen, tokenBusy,
  boards, addTargetBoard, searchOpen, wrapRef,
  onQuery, onAdd, onPick, onSearch, onSelectBoard, onToggleSearch, onRefreshTokens,
}: Props) {
  const choices = BOARD_ORDER.filter((id) => boards.some((board) => board.id === id));
  return (
    <div className={styles.addRow} ref={wrapRef}>
      {panel === "deck" && (
        <DeckSearchToggle open={searchOpen} onToggle={onToggleSearch} />
      )}
      {panel === "deck" && <span className={styles.barRule} aria-hidden="true" />}
      {panel === "deck" && (
        <div className={styles.boardPills} role="radiogroup" aria-label="Add to">
          {choices.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={addTargetBoard === id}
              className={addTargetBoard === id ? styles.boardPillOn : styles.boardPill}
              onClick={() => onSelectBoard(id)}
            >
              {BOARD_SHORT[id]}
            </button>
          ))}
        </div>
      )}
      {panel === "deck" && <span className={styles.barRule} aria-hidden="true" />}
      <div className={styles.inputWrap}>
        <input
          className={styles.input}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAdd(query.trim());
            }
          }}
          placeholder={panel === "tokens" ? "Token name…" : "Card name…"}
          autoComplete="off"
        />
        {suggestOpen && suggestions.length > 0 && (
          <ul className={styles.suggestList}>
            {suggestions.map((card) => (
              <li key={card.id || card.name}>
                <button
                  type="button"
                  className={styles.suggestItem}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => (card.id ? onPick(card) : onAdd(card.name))}
                >
                  <span className={styles.suggestMain}>
                    <ManaCost cost={card.mana_cost} size={14} />
                    <span>{card.name}</span>
                  </span>
                  {card.type_line ? <span className={styles.suggestType}>{card.type_line}</span> : null}
                </button>
              </li>
            ))}
            {query.trim().length >= 2 && (
              <li>
                <button
                  type="button"
                  className={styles.suggestSearch}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSearch(query.trim())}
                >
                  Search “{query.trim()}”
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
      <Button
        type="button"
        level="primary"
        className={styles.primaryBtn}
        disabled={!query.trim()}
        onClick={() => onAdd(query.trim())}
      >
        Add
      </Button>
      {panel === "deck" && <span className={styles.barRule} aria-hidden="true" />}
      {panel === "tokens" && (
        <button
          type="button"
          className={styles.addRowBtn}
          disabled={tokenBusy}
          onClick={onRefreshTokens}
        >
          {tokenBusy ? "Refreshing…" : "Refresh"}
        </button>
      )}
    </div>
  );
}
