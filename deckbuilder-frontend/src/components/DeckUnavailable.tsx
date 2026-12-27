import { Button } from "./Button";
import styles from "../pages/DeckBuilderPage.module.css";

/** Shown for a private deck and for one that does not exist, so a link never gives away which it is. */
export function DeckUnavailable({ signedIn }: { signedIn: boolean }) {
  return (
    <section className={styles.unavailable}>
      <h1 className={styles.title}>This deck isn’t available</h1>
      <p className={styles.empty}>
        {signedIn
          ? "It may be private, or it may have been deleted."
          : "It may be private, or it may have been deleted. If it is yours, log in to open it."}
      </p>
      <div className={styles.unavailableActions}>
        {signedIn ? (
          <Button to="/my-decks" level="primary" className={styles.primaryBtn}>My decks</Button>
        ) : (
          <Button to="/login" level="primary" className={styles.primaryBtn}>Log in</Button>
        )}
        <Button to="/decks" level="support" className={styles.unavailableLink}>Public decks</Button>
      </div>
    </section>
  );
}
