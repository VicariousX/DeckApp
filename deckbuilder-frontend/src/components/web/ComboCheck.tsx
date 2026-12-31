import { useMemo } from "react";
import { useConfirmedCombos } from "../../hooks/useConfirmedCombos";
import type { ComboLock } from "../../lib/combos";
import { verdictOn, type ConfirmedCombo } from "../../lib/confirmed";
import { shortName } from "../../lib/web/graph";
import styles from "./LinkDetails.module.css";

const NOBODY: string[] = [];

/** Whether a combo someone made is a listed one. It confirms and offers nothing to add. */
export function ComboCheck({ combo }: { combo: ComboLock }) {
  const cards = useMemo(() => combo.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase())), [combo]);
  const { list, busy, failed, retry } = useConfirmedCombos(cards, NOBODY, true);
  if (new Set(cards).size < 2) return null;
  if (busy) return <p className={styles.quiet} role="status">Checking this combo…</p>;
  if (failed)
    return (
      <p className={styles.quiet} role="status">
        This combo could not be checked. <button type="button" className={`btn-action ${styles.act}`} onClick={retry}>Try again</button>
      </p>
    );
  const { listed, ways, about, spare } = verdictOn(combo, list);
  if (!about)
    return (
      <div className={styles.check} role="status">
        <strong>Not confirmed</strong>
        <p>Commander Spellbook doesn’t list a combo with only these cards. It can still work, if it is new or few people play it.</p>
      </div>
    );
  return (
    <div className={styles.check} data-ok="" role="status">
      <strong>{listed === ways ? "Confirmed" : `Confirmed for ${listed} of ${ways} combinations`}</strong>
      {spare.length > 0 && <p>The listed combo doesn’t use {spare.map((card) => shortName(card.name)).join(" or ")}.</p>}
      <ComboSteps about={about} />
    </div>
  );
}

/** How a listed combo works, in the list's own words, with the credit its terms ask for. */
export function ComboSteps({ about, open }: { about: ConfirmedCombo; open?: boolean }) {
  const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
  return (
    <>
      <details className={styles.says} open={open}>
        <summary>How it works</summary>
        {(about.before || about.mana || about.also.length > 0) && (
          <>
            <p className={styles.quiet}>Before you start</p>
            <ul className={styles.steps}>
              {lines(about.before).map((line) => <li key={line}>{line}</li>)}
              {about.mana && <li>Mana: {about.mana}</li>}
              {about.also.map((part) => <li key={part}>Also uses: {part}</li>)}
            </ul>
          </>
        )}
        <ol className={styles.steps}>{lines(about.steps).map((line, i) => <li key={i}>{line}</li>)}</ol>
        <p className={styles.quiet}>Gives: {about.makes.join(", ")}</p>
      </details>
      <p className={styles.quiet}>From <a href={about.url} target="_blank" rel="noreferrer">Commander Spellbook</a></p>
    </>
  );
}
