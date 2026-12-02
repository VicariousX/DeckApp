import { useState, type ReactNode } from "react";
import styles from "../pages/DeckBuilderPage.module.css";

type Props = {
  cardFilter: string;
  onFilter: (filter: string) => void;
  tools?: ReactNode;
};

export function DeckToolbar({ cardFilter, onFilter, tools }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <div className={styles.toolbar}>
      <div className={styles.toolbarFilterWrap}>
        <input
          className={`${styles.input} ${styles.toolbarFilter}`}
          placeholder="Filter this deck"
          value={cardFilter}
          onChange={(e) => onFilter(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-describedby={focused ? "deck-filter-hint" : undefined}
        />
        {focused && (
          <p id="deck-filter-hint" className={styles.filterHint}>
            {"Name, type, oracle, MV<=3, c:wu, id:bug"}
          </p>
        )}
      </div>
      {tools ? <span className={styles.barRule} aria-hidden="true" /> : null}
      {tools}
    </div>
  );
}