import { useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthProvider";
import { useConfirmedCombos } from "../../hooks/useConfirmedCombos";
import type { ComboLock } from "../../lib/combos";
import { editWording, gapsIn, keepWording, linesOf, missingPayoffs, takePayoffs, takeWording, verdictOn, type ConfirmedCombo } from "../../lib/confirmed";
import { shortName } from "../../lib/web/graph";
import { SourceLink } from "../SourceLink";
import styles from "./LinkDetails.module.css";

const NOBODY: string[] = [];
const NOTHING: ConfirmedCombo[] = [];
type Update = (change: (combo: ComboLock) => ComboLock) => void;

/** How someone's own combo works, and whether it is a listed one. It confirms and offers nothing to add. */
export function ComboCheck({ combo, listed: known = NOTHING, onUpdate }: { combo: ComboLock; /** Listed combos that are known already. The deck’s are looked up with its commander. */ listed?: ConfirmedCombo[]; onUpdate: Update }) {
  const { user } = useAuth();
  const cards = useMemo(() => combo.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase())), [combo.columns]);
  const { list, busy, failed, sure, retry } = useConfirmedCombos(cards, NOBODY, Boolean(user));
  const { listed, ways, about, spare } = useMemo(() => verdictOn(combo, [...list, ...known]), [combo, list, known]);
  const extra = about ? missingPayoffs(combo, about) : [];
  let verdict;
  if (new Set(cards).size < 2) verdict = null;
  else if (!user) verdict = <p className={styles.quiet}>Log in to check this combo.</p>;
  else if (busy) verdict = <p className={styles.quiet} role="status">Checking this combo…</p>;
  else if (failed || (!about && !sure))
    verdict = (
      <p className={styles.quiet} role="status">
        This combo could not be {failed ? "checked" : "fully checked"}. <button type="button" className={`btn-action ${styles.act}`} onClick={retry}>Try again</button>
      </p>
    );
  else if (!about)
    verdict = (
      <div className={styles.check} role="status">
        <strong>Potential combo</strong>
        <p>Commander Spellbook doesn’t list a combo with only these cards. It can still work, if it is new or few people play it.</p>
      </div>
    );
  else
    verdict = (
      <div className={styles.check} data-ok="" role="status">
        <strong>{listed === ways ? "Verified combo" : `Verified for ${listed} of ${ways} combinations`}</strong>
        {spare.length > 0 && <p>The listed combo doesn’t use {spare.map((card) => shortName(card.name)).join(" or ")}.</p>}
        <p><SourceLink href={about.url} says="Listed on" /></p>
        {extra.length > 0 && (
          <>
            <p>It also gives {extra.map((text) => text.replace(/^I(?=nfinite)/, "i")).join(", ")}.</p>
            <button type="button" className={`btn-action ${styles.act}`} onClick={() => onUpdate((now) => takePayoffs(now, about))}>Add {extra.length === 1 ? "this payoff" : "these payoffs"}</button>
          </>
        )}
      </div>
    );
  return (
    <>
      {verdict}
      <Steps key={combo.steps ?? ""} combo={combo} onSave={(steps) => onUpdate((now) => editWording(now, steps))} />
      {about && !busy && <Wording combo={combo} about={about} onUpdate={onUpdate} />}
    </>
  );
}

/** Saved when people leave the field, like the notes on each card. */
function Steps({ combo, onSave }: { combo: ComboLock; onSave: (steps: string) => void }) {
  const [text, setText] = useState(combo.steps ?? "");
  return (
    <section className={styles.how}>
      <label>
        <strong>How it works</strong>
        <textarea
          className={styles.note}
          rows={3}
          value={text}
          placeholder="Say how it works, one step a line"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text.trim() !== (combo.steps ?? "").trim() && onSave(text.trim())}
        />
      </label>
      {combo.stepsFrom && <SourceLink href={combo.stepsFrom.url} says={combo.stepsFrom.edited ? "Adapted from" : "From"} />}
    </section>
  );
}

/** The person's explanation beside the listed one. Nothing changes until they choose. */
function Wording({ combo, about, onUpdate }: { combo: ComboLock; about: ConfirmedCombo; onUpdate: Update }) {
  const take = () => onUpdate((now) => takeWording(now, about));
  if (combo.stepsFrom?.id === about.id) {
    if (!combo.stepsBefore) return null;
    return <button type="button" className={`btn-action ${styles.act}`} onClick={() => onUpdate((now) => keepWording(now, about))}>Go back to my wording</button>;
  }
  const own = Boolean(combo.steps?.trim() || combo.columns.some((part) => part.note?.trim()));
  const gaps = own ? gapsIn(combo, about) : [];
  const kept = combo.stepsKept === about.id;
  const says = !own
    ? "You haven’t explained this combo yet. You can use this wording."
    : gaps.length
      ? `This also says ${gaps.length < 3 ? gaps.join(" and ") : `${gaps.slice(0, -1).join(", ")} and ${gaps.at(-1)}`}. Yours doesn’t.`
      : "Yours covers the same things. Keep the one you find clearer.";
  return (
    <details className={styles.says} open={!kept}>
      <summary>Commander Spellbook’s wording</summary>
      <p className={styles.quiet}>{says}</p>
      <ComboSteps about={about} />
      <div className={styles.row}>
        <button type="button" className={`${own ? "btn-action" : "btn-main"} ${styles.act}`} onClick={take}>Use this wording</button>
        {own && !kept && <button type="button" className={`btn-action ${styles.act}`} onClick={() => onUpdate((now) => keepWording(now, about))}>Keep mine</button>}
      </div>
    </details>
  );
}

/** How a listed combo works, in the list's own words, with the credit its terms ask for. */
export function ComboSteps({ about }: { about: ConfirmedCombo }) {
  return (
    <div>
      {(about.before || about.mana || about.also.length > 0) && (
        <>
          <p className={styles.quiet}>Before you start</p>
          <ul className={styles.steps}>
            {linesOf(about.before).map((line) => <li key={line}>{line}</li>)}
            {about.mana && <li>Mana: {about.mana}</li>}
            {about.also.map((part) => <li key={part}>Also uses: {part}</li>)}
          </ul>
        </>
      )}
      <ol className={styles.steps}>{linesOf(about.steps).map((line, i) => <li key={i}>{line}</li>)}</ol>
      <p className={styles.quiet}>Gives: {about.makes.join(", ")}</p>
      <SourceLink href={about.url} />
    </div>
  );
}
