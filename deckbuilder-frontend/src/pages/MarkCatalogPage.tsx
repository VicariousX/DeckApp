import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/Button";
import { ErrorNotice } from "../components/ErrorNotice";
import { MarkEditor } from "../components/marks/MarkEditor";
import styles from "../components/marks/Marks.module.css";
import { useCatalog } from "../hooks/useCatalog";
import { useIsAdmin } from "../hooks/useIsAdmin";
import { MECHANIC_FAMILIES, allMechanics, type MechanicDef, type MechanicFamilyDef } from "../lib/mechanics/catalog";
import { loadMarkCounts, loadMechanics, saveFamily } from "../services/mechanicCatalog";

const cardsWith = (id: string) => `/search/results?mode=advanced&q=${encodeURIComponent(`mech:${id}`)}&n=30`;

/** Every mark a card can get, for the owner to read and change. */
export function MarkCatalogPage() {
  const admin = useIsAdmin();
  if (admin === null) return <div className={styles.page}><p className={styles.note}>Loading…</p></div>;
  if (!admin) {
    return (
      <div className={styles.page}>
        <div className={styles.head}><h1>Mark catalog</h1></div>
        <p className={styles.note}>Only the owner of DeckApp can open this page. You can still mark cards from a card's Mechanics tab.</p>
      </div>
    );
  }
  return <Catalog />;
}

function Catalog() {
  const version = useCatalog();
  const [params] = useSearchParams();
  const [find, setFind] = useState(params.get("find") ?? "");
  const [family, setFamily] = useState("");
  const [off, setOff] = useState(false);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [editing, setEditing] = useState<{ mark?: MechanicDef } | null>(null);
  const [info, setInfo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    loadMechanics().then(({ error: failed }) => setError(failed && `The latest catalog could not be loaded. ${failed}`));
  useEffect(() => {
    void load();
    void loadMarkCounts().then(setCounts);
  }, []);

  const { groups, shown, onList, offList } = useMemo(() => {
    const every = allMechanics();
    const q = find.trim().toLowerCase();
    const hits = every
      .filter((mark) => Boolean(mark.retired) === off && (!family || mark.family === family))
      .filter((mark) => !q || [mark.name, mark.id, mark.hint].some((text) => text.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      groups: MECHANIC_FAMILIES.map((item) => ({ family: item, marks: hits.filter((mark) => mark.family === item.id) })).filter(({ marks }) => marks.length),
      shown: hits.length,
      onList: every.filter((mark) => !mark.retired).length,
      offList: every.filter((mark) => mark.retired).length,
    };
    // `version` stands for the catalog, which changes in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, family, off, version]);

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1>Mark catalog</h1>
          <p className={styles.note}>{onList} marks people can put on cards and combos, search by, and build synergies from. A change shows up for everyone the next time they open DeckApp.</p>
        </div>
        <Button kind="main" onClick={() => setEditing({})}>New mark</Button>
      </div>
      <div className={styles.bar}>
        <input className={styles.input} type="search" aria-label="Find a mark" placeholder="Find a mark" value={find} onChange={(e) => setFind(e.target.value)} />
        <select className={styles.input} aria-label="Category" value={family} onChange={(e) => setFamily(e.target.value)}>
          <option value="">All categories</option>
          {MECHANIC_FAMILIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        {(offList > 0 || off) && <Button kind="choice" aria-pressed={off} onClick={() => setOff(!off)}>Off the list ({offList})</Button>}
      </div>
      <ErrorNotice message={error} onRetry={() => void load()} onDismiss={() => setError(null)} />
      {info && <p className={styles.note} role="status" style={{ marginBottom: "0.8rem" }}>{info}</p>}

      {!shown && (
        <p className={styles.note}>
          {off ? "Nothing here is off the list." : find.trim() ? `No mark matches “${find.trim()}”. New mark adds it.` : "This category has no marks yet."}
        </p>
      )}
      {groups.map(({ family: item, marks }) => (
        <section key={item.id} className={styles.family} aria-label={item.label}>
          <FamilyHead family={item} count={marks.length} onSaved={setInfo} onError={setError} />
          <ul className={styles.list}>
            {marks.map((mark) => (
              <li key={mark.id}>
                <button type="button" className={`btn-menu ${styles.row}`} aria-label={`Edit ${mark.name}`} onClick={() => setEditing({ mark })}>
                  <span className={styles.name}>{mark.name}</span>
                  <span className={styles.hint}>{mark.hint}</span>
                </button>
                {counts && (counts[mark.id]
                  ? <Button kind="menu" to={cardsWith(mark.id)} className={styles.count} aria-label={`See the cards marked ${mark.name}`}>{counts[mark.id].toLocaleString()} card{counts[mark.id] === 1 ? "" : "s"}</Button>
                  : <span className={styles.count}>No cards</span>)}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <MarkEditor
          mark={editing.mark}
          start={{ name: shown ? "" : find.trim(), family }}
          cards={editing.mark && counts?.[editing.mark.id]}
          onSaved={(_, note) => {
            setEditing(null);
            setInfo(note);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function FamilyHead({ family, count, onSaved, onError }: { family: MechanicFamilyDef; count: number; onSaved: (note: string) => void; onError: (error: string | null) => void }) {
  const [label, setLabel] = useState<string | null>(null);
  if (label === null) {
    return (
      <div className={styles.familyHead}>
        <h2>{family.label}</h2>
        <span className={styles.note}>{count}</span>
        <Button kind="action" aria-label={`Rename ${family.label}`} onClick={() => setLabel(family.label)}>Rename</Button>
      </div>
    );
  }
  const next = label.trim();
  const taken = MECHANIC_FAMILIES.some((item) => item.id !== family.id && item.label.toLowerCase() === next.toLowerCase());
  return (
    <div className={styles.familyHead}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!next || taken) return;
          setLabel(null);
          if (next === family.label) return;
          void saveFamily({ ...family, label: next }).then(({ error }) => {
            onError(error && `${family.label} was not renamed. ${error}`);
            if (!error) onSaved(`${family.label} is now ${next}.`);
          });
        }}
      >
        <input className={styles.input} aria-label="Category name" autoFocus maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} />
        <Button kind="main" type="submit" disabled={!next || taken}>Save</Button>
        <Button kind="action" onClick={() => setLabel(null)}>Cancel</Button>
      </form>
      {taken && <span className={styles.warn}>Another category has that name.</span>}
    </div>
  );
}
