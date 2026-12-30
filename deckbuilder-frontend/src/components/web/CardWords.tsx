import { useCardText } from "../../hooks/useCardText";
import { renderTextWithSymbols } from "../../utils/symbols";
import { ManaCost } from "../ManaCost";
import styles from "./CardWords.module.css";

/** A card's cost, type and rules text. */
export function CardWords({ name }: { name: string }) {
  const read = useCardText(name);
  if (!read?.faces) return <p className={styles.words}>{read?.failed ? "The card text could not be loaded." : "Loading card text…"}</p>;
  const many = read.faces.length > 1;
  return (
    <div className={styles.words}>
      {read.faces.map((face, i) => (
        <section key={i}>
          {many && <strong>{face.name}</strong>}
          <p className={styles.type}>
            <span>{face.type}</span>
            <ManaCost cost={face.mana} size={14} />
          </p>
          {face.text.split("\n").filter(Boolean).map((line, j) => <p key={j}>{renderTextWithSymbols(line, 14)}</p>)}
          {face.size && <p className={styles.size}>{face.size}</p>}
        </section>
      ))}
    </div>
  );
}
