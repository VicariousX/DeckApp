import { useState } from "react";
import { marksOn } from "../lib/comboPlan";
import type { ComboLock } from "../lib/combos";
import { useCatalog } from "../hooks/useCatalog";
import { AGENCY_LABEL, mechanicById, type Agency, type MechanicFamily } from "../lib/mechanics/catalog";
import { MarkFields } from "./MarkFields";
import picker from "./MechanicMarkPicker.module.css";
import styles from "./ComboMarks.module.css";

type Side = "gains" | "feeds";

type Props = {
  combo: ComboLock;
  onUpdate: (change: (combo: ComboLock) => ComboLock) => void;
  /** What its cards suggest, until the person says. */
  guess?: Record<Side, string[]>;
};

/** The mechanics a combo causes and benefits from, marked the way a card is. Saved with the combo. */
export function ComboMarks({ combo, onUpdate, guess }: Props) {
  useCatalog();
  const [adding, setAdding] = useState(false);
  const [family, setFamily] = useState<MechanicFamily | "">("");
  const [mechanicId, setMechanicId] = useState("");
  const [relation, setRelation] = useState<Agency>("cause");

  const said = marksOn(combo);
  const guessed = Boolean(guess) && !said.gains && !said.feeds;
  const gains = said.gains ?? guess?.gains ?? [];
  const feeds = said.feeds ?? guess?.feeds ?? [];
  const marks = [...new Set([...feeds, ...gains])].map((id) => ({
    id,
    relation: (feeds.includes(id) ? (gains.includes(id) ? "both" : "cause") : "benefit") as Agency,
  }));
  const selected = mechanicId ? mechanicById(mechanicId) : undefined;

  /** Both sides are saved at once: from the first change on, the list is the person's. */
  function put(id: string, as: Agency | null) {
    const next = (list: string[], on: boolean) => (on ? [...list.filter((item) => item !== id), id] : list.filter((item) => item !== id));
    const change = { gains: next(gains, as === "benefit" || as === "both"), feeds: next(feeds, as === "cause" || as === "both") };
    onUpdate((now) => ({ ...now, ...change }));
  }

  function add() {
    if (!selected) return;
    put(selected.id, relation);
    setMechanicId("");
  }

  return (
    <section className={styles.marks} aria-label={`Marks on ${combo.name || "this combo"}`}>
      <div className={picker.sectionHead}>
        <h3>On this combo</h3>
        <span>{marks.length}</span>
      </div>
      {!marks.length && <p className={picker.empty}>No marks yet. Add how this combo uses a mechanic.</p>}
      {guessed && marks.length > 0 && <p className={picker.lead}>Suggested from its cards. Change any and the list is yours.</p>}
      {marks.length > 0 && (
        <ul className={picker.markList}>
          {marks.map((mark) => {
            const def = mechanicById(mark.id);
            return (
              <li key={mark.id} className={picker.mark}>
                <strong>{def?.name ?? mark.id}</strong>
                <span className={picker.def} title={def?.hint}>{def?.hint}</span>
                <span className={picker.role}>{AGENCY_LABEL[mark.relation]}</span>
                <button type="button" className={`btn-icon ${styles.drop}`} aria-label={`Remove ${def?.name ?? mark.id}`} onClick={() => put(mark.id, null)}>×</button>
              </li>
            );
          })}
        </ul>
      )}
      {adding && (
        <div className={styles.fields}>
          <MarkFields
            family={family}
            mechanicId={mechanicId}
            relation={relation}
            onFamily={(next) => {
              setFamily(next);
              setMechanicId("");
            }}
            onMechanic={setMechanicId}
            onRelation={setRelation}
          />
        </div>
      )}
      <div className={styles.row}>
        {adding ? (
          <>
            <button type="button" className={`btn-main ${styles.act}`} disabled={!selected} onClick={add}>{selected ? `Add ${selected.name}` : "Add"}</button>
            <button type="button" className={`btn-action ${styles.act}`} onClick={() => setAdding(false)}>Done</button>
          </>
        ) : (
          <button type="button" className={`btn-action ${styles.act}`} onClick={() => setAdding(true)}>Add a mark</button>
        )}
        {guess && !guessed && (guess.gains.length > 0 || guess.feeds.length > 0) && (
          <button type="button" className={`btn-menu ${styles.act}`} onClick={() => onUpdate((now) => ({ ...now, gains: undefined, feeds: undefined }))}>Use the suggested marks</button>
        )}
      </div>
    </section>
  );
}
