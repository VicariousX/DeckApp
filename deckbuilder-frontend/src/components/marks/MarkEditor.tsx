import { useId, useState } from "react";
import { MECHANICS, MECHANIC_FAMILIES, allMechanics, familyLabel, mechanicById, type MechanicDef } from "../../lib/mechanics/catalog";
import { THEMES } from "../../lib/suggest";
import { newFamilyId, newMechanicId, saveFamily, saveMechanic } from "../../services/mechanicCatalog";
import { Button } from "../Button";
import { Modal } from "../Modal";
import styles from "./Marks.module.css";

const NEW = "+new";
const TYPES = ["Artifact", "Creature", "Enchantment", "Instant", "Sorcery", "Planeswalker", "Legendary"];

type Props = {
  /** The mark to change. Without it, a new one is made. */
  mark?: MechanicDef;
  /** What a new one starts with. */
  start?: { name?: string; family?: string };
  /** How many cards have it, where that is known. */
  cards?: number;
  onSaved: (mark: MechanicDef, note: string) => void;
  onClose: () => void;
};

/** Makes a mark for the catalog, or changes one. Only the owner's account can save. */
export function MarkEditor({ mark, start, cards, onSaved, onClose }: Props) {
  const [name, setName] = useState(mark?.name ?? start?.name ?? "");
  const [family, setFamily] = useState(mark?.family ?? start?.family ?? "");
  const [label, setLabel] = useState("");
  const [hint, setHint] = useState(mark?.hint ?? "");
  const [cardType, setCardType] = useState(mark?.cardType ?? "");
  const [fedBy, setFedBy] = useState(mark?.fedBy ?? []);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = useId();

  const trimmed = name.trim();
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const twin = trimmed ? allMechanics().find((item) => item.id !== mark?.id && item.family === family && same(item.name, trimmed)) : undefined;
  const labelTaken = family === NEW && MECHANIC_FAMILIES.some((item) => same(item.label, label));
  const ready = Boolean(trimmed && family && (family !== NEW || label.trim()) && !twin && !labelTaken);
  const within = mark ? THEMES.filter((theme) => theme.id !== mark.id && theme.gains.includes(mark.id)).map((theme) => theme.name) : [];

  function addMark(text: string) {
    const found = MECHANICS.find((item) => same(item.name, text) && item.id !== mark?.id);
    setAdding(found ? "" : text);
    if (found && !fedBy.includes(found.id)) setFedBy([...fedBy, found.id]);
  }

  async function save(change: Partial<MechanicDef> = {}, note?: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    let into = family;
    if (into === NEW) {
      into = newFamilyId(label);
      const made = await saveFamily({ id: into, label: label.trim() });
      if (made.error) {
        setBusy(false);
        setError(made.error);
        return;
      }
      setFamily(into);
    }
    const next: MechanicDef = {
      id: mark?.id ?? newMechanicId(trimmed),
      name: trimmed,
      family: into,
      hint: hint.trim(),
      ...(fedBy.length ? { fedBy } : {}),
      ...(cardType.trim() ? { cardType: cardType.trim() } : {}),
      ...(mark?.retired ? { retired: true } : {}),
      ...change,
    };
    const saved = await saveMechanic(next);
    setBusy(false);
    if (saved.error) setError(saved.error);
    else onSaved(next, note ?? (mark ? `${next.name} saved.` : `${next.name} added to ${familyLabel(into)}.`));
  }

  return (
    <Modal onClose={onClose} style={{ width: "min(520px, 94vw)", flex: "0 1 auto", margin: "auto" }}>
      <form
        className={styles.editor}
        onSubmit={(e) => {
          e.preventDefault();
          // The form can sit inside another one's React tree, such as a card's.
          e.stopPropagation();
          if (ready) void save();
        }}
      >
        <h2>{mark ? "Edit mark" : "New mark"}</h2>
        <label className={styles.field}>
          <span>Name</span>
          <input className={styles.input} value={name} maxLength={40} autoFocus={!mark} placeholder="Artifact ETB" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Category</span>
          <select className={styles.input} value={family} onChange={(e) => setFamily(e.target.value)}>
            <option value="" disabled>Choose a category</option>
            {MECHANIC_FAMILIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            <option value={NEW}>New category…</option>
          </select>
        </label>
        {family === NEW && (
          <label className={styles.field}>
            <span>Name of the new category</span>
            <input className={styles.input} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
          </label>
        )}
        {twin && <p className={styles.warn}>{familyLabel(family)} already has {twin.name}{twin.retired ? ". It was taken off the list, and you can put it back under Off the list" : ""}.</p>}
        {labelTaken && <p className={styles.warn}>There is already a category called {label.trim()}.</p>}
        <label className={styles.field}>
          <span>What it means</span>
          <textarea className={styles.input} rows={2} value={hint} maxLength={200} placeholder="When an artifact enters, tokens included" onChange={(e) => setHint(e.target.value)} />
        </label>

        <fieldset className={styles.also}>
          <legend>What else causes it</legend>
          <p className={styles.note}>
            Synergies pair cards that benefit from this mark with cards that cause it. These count as causing it too, without a mark of their own.
            {within.length > 0 && ` It is part of ${within.join(" and ")}, which has its own list. This adds to it.`}
          </p>
          <label className={styles.field}>
            <span>Every card of this type</span>
            <input className={styles.input} list={`${ids}-types`} value={cardType} maxLength={40} placeholder="None" onChange={(e) => setCardType(e.target.value)} />
            <datalist id={`${ids}-types`}>{TYPES.map((type) => <option key={type} value={type} />)}</datalist>
          </label>
          <div className={styles.field}>
            <span id={`${ids}-marks`}>Cards that cause these marks</span>
            {fedBy.length > 0 && (
              <ul className={styles.chips}>
                {fedBy.map((id) => {
                  const called = mechanicById(id)?.name ?? id;
                  return (
                    <li key={id}>
                      {called}
                      <button type="button" className="btn-icon" aria-label={`Remove ${called}`} onClick={() => setFedBy(fedBy.filter((item) => item !== id))}>×</button>
                    </li>
                  );
                })}
              </ul>
            )}
            <input
              className={styles.input}
              list={`${ids}-list`}
              aria-labelledby={`${ids}-marks`}
              value={adding}
              placeholder="Add a mark, such as Treasure"
              onChange={(e) => addMark(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const near = MECHANICS.find((item) => adding.trim() && item.name.toLowerCase().includes(adding.trim().toLowerCase()));
                if (near) addMark(near.name);
              }}
            />
            <datalist id={`${ids}-list`}>
              {MECHANICS.filter((item) => item.id !== mark?.id && !fedBy.includes(item.id)).map((item) => <option key={item.id} value={item.name} />)}
            </datalist>
          </div>
        </fieldset>

        {error && <p className={styles.warn} role="alert">Not saved. {error}</p>}
        <div className={styles.actions}>
          {mark && (
            <Button
              kind="action"
              className={mark.retired ? undefined : "is-danger"}
              disabled={busy || !ready}
              onClick={() => void save({ retired: !mark.retired }, mark.retired ? `${trimmed} is back on the list.` : `${trimmed} is off the list.${cards ? ` The ${cards.toLocaleString()} card${cards === 1 ? "" : "s"} with it keep it.` : ""}`)}
            >
              {mark.retired ? "Put back on the list" : "Take off the list"}
            </Button>
          )}
          <span className={styles.grow} />
          <Button kind="action" onClick={onClose}>Cancel</Button>
          <Button kind="main" type="submit" disabled={busy || !ready}>{busy ? "Saving…" : mark ? "Save" : "Add mark"}</Button>
        </div>
      </form>
    </Modal>
  );
}
