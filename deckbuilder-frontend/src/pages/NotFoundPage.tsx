import { Button } from "../components/Button";
import styles from "./NotFoundPage.module.css";

export function NotFoundPage() {
  return (
    <section className={styles.page}>
      <h1>Page not found</h1>
      <p>There is nothing at this address. The link may be old or mistyped.</p>
      <div className={styles.actions}>
        <Button to="/" kind="main">Home</Button>
        <Button to="/search?mode=standard" kind="action">Search cards</Button>
      </div>
    </section>
  );
}
