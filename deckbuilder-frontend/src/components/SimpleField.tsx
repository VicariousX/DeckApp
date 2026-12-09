import type { SimpleDesign } from "../theme/simple";
import styles from "./SimpleField.module.css";

export function SimpleField({ design }: { design: SimpleDesign }) {
  if (design === "blank") return null;
  if (design === "flow") return <div className={styles.field} data-simple-field="flow" aria-hidden />;
  return <div className={`${styles.field} ${styles.horizon}`} aria-hidden />;
}
