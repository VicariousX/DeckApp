import type { SimpleDesign } from "../theme/simple";
import styles from "./SimpleField.module.css";

export function SimpleField({ design }: { design: SimpleDesign }) {
  if (design === "blank") return null;
  if (design === "lotus") {
    return (
      <div className={styles.lotus} aria-hidden>
        <i className={styles.petal} />
        <i className={styles.petal} />
        <i className={styles.petal} />
        <i className={styles.petal} />
        <i className={styles.petal} />
      </div>
    );
  }
  return <div className={`${styles.field} ${styles[design]}`} aria-hidden />;
}
