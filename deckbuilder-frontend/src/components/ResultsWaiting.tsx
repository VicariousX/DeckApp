import { Waiting } from "./Waiting";
import styles from "./ResultsWaiting.module.css";

/** Stands where the cards will be while a search runs. */
export function ResultsWaiting({ tiles = 10 }: { tiles?: number }) {
  return (
    <div className={styles.wrap}>
      <Waiting label="Searching for cards…" className={styles.label} />
      <div className={styles.grid} aria-hidden>
        {Array.from({ length: tiles }, (_, index) => (
          <span key={index} className={styles.tile} style={{ animationDelay: `${index * 90}ms` }} />
        ))}
      </div>
    </div>
  );
}
