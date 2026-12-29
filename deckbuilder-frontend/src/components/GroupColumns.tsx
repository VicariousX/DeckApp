import { useRef, type ReactNode } from "react";
import { useColumnFit } from "../hooks/useColumnFit";
import { packColumns } from "../lib/deck/packColumns";
import styles from "../pages/DeckBuilderPage.module.css";

const COLUMN = 280;
const GAP = 16;

type Item = { key: string; rows: number; node: ReactNode };

/**
 * Card groups side by side, as many as fit. The rest go under the shortest column,
 * so a wide deck never runs off the side of the page.
 */
export function GroupColumns({ items }: { items: Item[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const fits = useColumnFit(ref, COLUMN, GAP);

  return (
    <div className={styles.groupsPacked} ref={ref}>
      {packColumns(items, fits).map((column) => (
        <div key={column[0].key} className={styles.groupsPackedCol}>
          {column.map((item) => item.node)}
        </div>
      ))}
    </div>
  );
}

/** The same for stacks of card pictures, where each card but the last shows only its top edge. */
export function StackColumns({ items, cardSize }: { items: Item[]; cardSize: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const fits = useColumnFit(ref, cardSize + 12, 14);
  // In card tops: a whole card is about 5.6 of them.
  const sized = items.map((item) => ({ ...item, rows: item.rows + 5 }));
  return (
    <div className={`${styles.stacksRow} ${styles.stacksPacked}`} ref={ref}>
      {packColumns(sized, fits).map((column) => (
        <div key={column[0].key} className={styles.stacksPackedCol}>
          {column.map((item) => item.node)}
        </div>
      ))}
    </div>
  );
}
