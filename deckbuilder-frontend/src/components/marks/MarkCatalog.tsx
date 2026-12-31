import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../Button";
import { ErrorNotice } from "../ErrorNotice";
import { MarkEditor } from "./MarkEditor";
import styles from "./Marks.module.css";
import { useAuth } from "../../auth/AuthProvider";
import { useCatalog } from "../../hooks/useCatalog";
import { useIsAdmin } from "../../hooks/useIsAdmin";
import { MECHANIC_FAMILIES, allMechanics, type Agency, type MechanicDef, type MechanicFamilyDef, usedFamilies } from "../../lib/mechanics/catalog";
import { loadMarkCounts, loadMechanics, saveFamily } from "../../services/mechanicCatalog";
import { MOST, countSuggestions } from "../../services/markSuggestions";

// Only the owner needs it, and it brings every wording rule along.
const MarkCheck = lazy(() => import("./MarkCheck"));
const MarkSuggestions = lazy(() => import("./MarkSuggestions"));

const USES: { id: "" | Agency; label: string }[] = [
  { id: "", label: "Any" },
  { id: "cause", label: "Cause" },
  { id: "benefit", label: "Benefit" },
];

/**
 * Every mark a card can get. Picking one finds the cards that have it. The owner can also change the
 * catalog here; the database refuses changes from anyone else.
 */
export function MarkCatalog() {
  const version = useCatalog();
  const { user } = useAuth();
  const owner = useIsAdmin() === true;
  // Kept in the address, so coming back from the results finds the list as it was.
  const [params, setParams] = useSearchParams();
  const [find, setFind] = useState(params.get("find") ?? "");
  const family = params.get("family") ?? "";
  const uses = USES.find((item) => item.id === params.get("uses"))?.id ?? "";
  const [wantsOff, setOff] = useState(false);
  const off = owner && wantsOff;
  const [waiting, setWaiting] = useState(0);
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

  const view = params.get("view");
  useEffect(() => {
    if (user && !view) void countSuggestions().then(setWaiting);
  }, [user, view]);

  function keep(name: "find" | "family" | "uses" | "view", value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  const cardsWith = (id: string) => {
    const back = new URLSearchParams({ find, family, uses });
    return `/search/results?mode=marks&q=${encodeURIComponent(`mech:${id}${uses ? `:${uses}` : ""}`)}&n=30&from=${encodeURIComponent(back.toString())}`;
  };

  const { groups, shown, offList } = useMemo(() => {
    const every = allMechanics();
    const q = find.trim().toLowerCase();
    const hits = every
      .filter((mark) => Boolean(mark.retired) === off && (!family || mark.family === family))
      .filter((mark) => !q || [mark.name, mark.id, mark.hint].some((text) => text.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      groups: MECHANIC_FAMILIES.map((item) => ({ family: item, marks: hits.filter((mark) => mark.family === item.id) })).filter(({ marks }) => marks.length),
      shown: hits.length,
      offList: every.filter((mark) => mark.retired).length,
    };
    // `version` stands for the catalog, which changes in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, family, off, version]);

  if (user && view === "suggestions") {
    return (
      <Suspense fallback={<p className={styles.note} role="status">Loading suggestions…</p>}>
        <MarkSuggestions userId={user.id} owner={owner} onBack={() => keep("view", "")} />
      </Suspense>
    );
  }
  if (owner && view === "check") {
    return (
      <Suspense fallback={<p className={styles.note} role="status">Loading the check…</p>}>
        <MarkCheck onBack={() => keep("view", "")} />
      </Suspense>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <input
          className={styles.input}
          type="search"
          aria-label="Find a mark"
          placeholder="Find a mark"
          value={find}
          onChange={(e) => {
            setFind(e.target.value);
            keep("find", e.target.value);
          }}
        />
        <select className={styles.input} aria-label="Category" value={family} onChange={(e) => keep("family", e.target.value)}>
          <option value="">All categories</option>
          {(owner ? MECHANIC_FAMILIES : usedFamilies()).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <div className={styles.uses} role="group" aria-label="How the cards use it">
          {USES.map((item) => <button key={item.id} type="button" className="btn-choice" aria-pressed={uses === item.id} onClick={() => keep("uses", item.id)}>{item.label}</button>)}
        </div>
        {owner && (offList > 0 || off) && <Button kind="choice" aria-pressed={off} onClick={() => setOff(!off)}>Off the list ({offList})</Button>}
        {user && <Button kind="action" onClick={() => keep("view", "suggestions")}>Suggestions{waiting ? ` (${waiting < MOST ? waiting : `${MOST - 1}+`})` : ""}</Button>}
        {owner && <Button kind="action" onClick={() => keep("view", "check")}>Check cards</Button>}
        {owner && <Button kind="main" onClick={() => setEditing({})}>New mark</Button>}
      </div>
      <ErrorNotice message={error} onRetry={() => void load()} onDismiss={() => setError(null)} />
      {info && <p className={styles.note} role="status" style={{ marginBottom: "0.8rem" }}>{info}</p>}

      {!shown && (
        <p className={styles.note}>
          {off ? "Nothing here is off the list." : find.trim() ? `No mark matches “${find.trim()}”.${owner ? " New mark adds it." : ""}` : "This category has no marks yet."}
        </p>
      )}
      {groups.map(({ family: item, marks }) => (
        <section key={item.id} className={styles.family} aria-label={item.label}>
          <FamilyHead family={item} owner={owner} count={marks.length} onSaved={setInfo} onError={setError} />
          <ul className={styles.list}>
            {marks.map((mark) => (
              <li key={mark.id}>
                {counts && !counts[mark.id] ? (
                  <div className={styles.row}><Row mark={mark} says="No cards" /></div>
                ) : (
                  <Link to={cardsWith(mark.id)} className={`btn-menu ${styles.row}`}>
                    <Row mark={mark} says={counts && !uses ? `${counts[mark.id].toLocaleString()} card${counts[mark.id] === 1 ? "" : "s"}` : ""} />
                  </Link>
                )}
                {owner && <Button kind="menu" className={styles.edit} aria-label={`Edit ${mark.name}`} onClick={() => setEditing({ mark })}>Edit</Button>}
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

function Row({ mark, says }: { mark: MechanicDef; says: string }) {
  return (
    <>
      <span className={styles.name}>{mark.name}</span>
      <span className={styles.hint}>{mark.hint}</span>
      <span className={styles.count}>{says}</span>
    </>
  );
}

function FamilyHead({ family, owner, count, onSaved, onError }: { family: MechanicFamilyDef; owner: boolean; count: number; onSaved: (note: string) => void; onError: (error: string | null) => void }) {
  const [label, setLabel] = useState<string | null>(null);
  if (label === null) {
    return (
      <div className={styles.familyHead}>
        <h2>{family.label}</h2>
        <span className={styles.note}>{count}</span>
        {owner && <Button kind="action" aria-label={`Rename ${family.label}`} onClick={() => setLabel(family.label)}>Rename</Button>}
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
