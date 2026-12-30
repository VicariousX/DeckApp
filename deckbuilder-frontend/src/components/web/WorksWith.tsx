import { shortName } from "../../lib/web/graph";
import { toggleLink, type ComboLock } from "../../lib/combos";
import { hasSwaps, partnersIn, worksIn, worksWithText } from "../../lib/ways";
import { LinkArt } from "../LinkArt";
import styles from "./WorksWith.module.css";

type Props = {
  combo: ComboLock;
  /** The card the pairs are about, by oracle id. */
  card: string;
  onUpdate: (change: (combo: ComboLock) => ComboLock) => void;
  /** Starts closed, where the space is needed for other things. */
  folded?: boolean;
};

/** Which cards of the other parts go with this one. A tap turns a pair on or off. */
export function WorksWith({ combo, card, onUpdate, folded }: Props) {
  const partners = partnersIn(combo, card);
  if (!hasSwaps(combo) || !partners.length) return null;
  const works = worksIn(combo);
  const chips = (
    <div className={styles.chips}>
      {partners.map((partner) => {
        const on = works(partner.oracle_id, card);
        return (
          <button
            key={partner.oracle_id}
            type="button"
            className={`btn-choice ${styles.chip}`}
            aria-pressed={on}
            title={on ? "They work together" : "They don’t work together"}
            onClick={() => onUpdate((now) => toggleLink(now, card, partner.oracle_id))}
          >
            <LinkArt card={partner} className={styles.art} />
            <span>{shortName(partner.name)}</span>
            <svg viewBox="0 0 12 12" aria-hidden><path d={on ? "M2 6.5l3 3 5-7" : "M2.5 2.5l7 7m0-7l-7 7"} /></svg>
          </button>
        );
      })}
    </div>
  );
  const title = worksWithText(combo, card);
  if (folded) {
    return (
      <details className={styles.box}>
        <summary>{title}</summary>
        {chips}
      </details>
    );
  }
  return (
    <div className={styles.box} role="group" aria-label={title}>
      <p>{title}</p>
      {chips}
    </div>
  );
}
