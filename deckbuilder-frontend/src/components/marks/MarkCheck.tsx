import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../Button";
import { ErrorNotice } from "../ErrorNotice";
import styles from "./Marks.module.css";
import { mechanicById, type Agency } from "../../lib/mechanics/catalog";
import type { Suggestion } from "../../lib/mechanics/checker/check";
import { EVERY_CARD, checkName, dismissSuggestion, recentChecks, runCheck, saveCheck, undoCheck, type CheckProgress, type CheckedCard, type SavedCheck } from "../../services/markCheck";

const CardInspectorModal = lazy(() => import("../CardInspectorModal").then((loaded) => ({ default: loaded.CardInspectorModal })));

type Item = { key: string; card: CheckedCard; tip: Suggestion };
type Group = { key: string; title: string; why: string; items: Item[] };
type OpenCard = (card: CheckedCard) => void;

/** Rows shown at once in a group, so that a check of every card stays quick. */
const ROWS = 60;
const RELATION: Record<Agency, string> = { cause: "Cause", benefit: "Benefit", both: "Both" };

const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;
const markName = (id: string) => mechanicById(id)?.name ?? id;

function whatHappens({ action, relation, now }: Suggestion): string {
  if (action === "remove") return "Remove";
  if (action === "change") return `${RELATION[now!]} becomes ${RELATION[relation!]}`;
  return `Add as ${RELATION[relation!]}`;
}

/** The same rule is right or wrong for many cards at once, so its cards stand together. */
function grouped(items: Item[]): Group[] {
  const groups = new Map<string, Group>();
  for (const item of items) {
    const { action, mark, rule, why } = item.tip;
    const key = `${action}:${mark}:${rule}`;
    const group = groups.get(key) ?? { key, title: `${action === "add" ? "Add" : action === "remove" ? "Remove" : "Change"} ${markName(mark)}`, why, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));
}

/** The owner's check: reads cards by their wording and lists what their marks should say. Nothing changes until it is approved. */
export default function MarkCheck({ onBack }: { onBack: () => void }) {
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState<CheckProgress | null>(null);
  const [running, setRunning] = useState(false);
  /** Suggestions dealt with, by key. */
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  /** Ticks that differ from the start: clear ones start ticked, the others don't. */
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
  const [checks, setChecks] = useState<SavedCheck[]>([]);
  const [saving, setSaving] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<CheckedCard | null>(null);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    void recentChecks().then(setChecks);
    return () => stop.current?.abort();
  }, []);

  async function start() {
    const control = new AbortController();
    stop.current = control;
    setRunning(true);
    setProgress(null);
    setDone(new Set());
    setFlipped(new Set());
    setError(null);
    setInfo("");
    const { error: failed } = await runCheck(query.trim() || EVERY_CARD, setProgress, control.signal);
    if (stop.current !== control) return;
    setRunning(false);
    setError(failed);
  }

  const { clear, look, people, puzzling } = useMemo(() => {
    const found = progress?.found ?? [];
    const items = found
      .flatMap((card) => card.suggestions.map((tip): Item => ({ key: `${tip.card}:${tip.mark}`, card, tip })))
      .filter((item) => !done.has(item.key));
    return {
      clear: items.filter((item) => item.tip.clear),
      look: items.filter((item) => !item.tip.clear),
      people: found.flatMap((card) => card.people.map((differs) => ({ card, differs }))),
      puzzling: found.filter((card) => card.puzzling),
    };
  }, [progress, done]);

  const ticked = (item: Item) => item.tip.clear !== flipped.has(item.key);
  const approved = [...clear, ...look].filter(ticked);

  function tick(items: Item[], on: boolean) {
    setFlipped((before) => {
      const next = new Set(before);
      for (const { key, tip } of items) {
        if (on === tip.clear) next.delete(key);
        else next.add(key);
      }
      return next;
    });
  }

  const settle = (keys: string[], gone: boolean) =>
    setDone((before) => {
      const next = new Set(before);
      for (const key of keys) {
        if (gone) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  async function approve() {
    const keys = approved.map((item) => item.key);
    const name = checkName();
    settle(keys, true);
    setSaving(true);
    setError(null);
    setInfo("");
    const { saved, error: failed } = await saveCheck(name, approved.map((item) => item.tip));
    setSaving(false);
    // What was already saved is skipped if these are approved again.
    if (failed) {
      settle(keys, false);
      setError(`${saved ? `Only ${count(saved, "mark")} saved.` : "Nothing was saved."} ${failed}`);
    } else {
      const left = keys.length - saved;
      setInfo(`${count(saved, "mark")} saved.${left ? ` ${count(left, "mark")} had changed since they were read, so they stay as they are.` : ""}`);
    }
    if (saved) setChecks((before) => [{ name, marks: saved, saved_at: new Date().toISOString() }, ...before]);
  }

  async function dismiss(item: Item) {
    settle([item.key], true);
    const { error: failed } = await dismissSuggestion(item.tip);
    if (!failed) return;
    settle([item.key], false);
    setError(`${markName(item.tip.mark)} on ${item.card.name} is back on the list. ${failed}`);
  }

  async function undo(check: SavedCheck) {
    setChecks((before) => before.filter((item) => item !== check));
    setError(null);
    setInfo("");
    const { error: failed } = await undoCheck(check.name);
    if (failed) {
      setChecks((before) => [...before, check].sort((a, b) => b.saved_at.localeCompare(a.saved_at)));
      setError(`The check was not undone. ${failed}`);
    } else setInfo(`${count(check.marks, "mark")} put back. Check the cards again to see the suggestions.`);
  }

  const nothing = progress && !running && !clear.length && !look.length && !people.length && !puzzling.length;

  return (
    <div className={styles.page}>
      <form
        className={`${styles.bar} ${styles.checkBar}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!running) void start();
        }}
      >
        <Button kind="action" onClick={onBack}>All marks</Button>
        <input className={styles.input} type="search" aria-label="Cards to check" placeholder="Every card, or a search such as set:fdn" value={query} disabled={running} onChange={(e) => setQuery(e.target.value)} />
        {running ? <Button key="stop" kind="action" onClick={() => stop.current?.abort()}>Stop</Button> : <Button key="go" kind="main" type="submit">Check</Button>}
      </form>

      <ErrorNotice message={error} onDismiss={() => setError(null)} />
      {info && <p className={`${styles.note} ${styles.info}`} role="status">{info}</p>}
      {(running || progress) && (
        <div className={styles.progress} role="status">
          {running && <progress aria-label="Cards read" max={progress?.ofPages ?? 1} value={progress?.pages ?? 0} />}
          <span className={styles.note}>
            {progress ? `${count(progress.read, "card")} read${running && progress.ofPages > progress.pages ? `, about ${Math.max(1, Math.round((progress.read / progress.pages) * progress.ofPages)).toLocaleString()} in all` : ""}.` : "Reading the first cards…"}
          </span>
        </div>
      )}
      {!running && !progress && !error && (
        <p className={`${styles.note} ${styles.intro}`}>The check compares each card's wording with its marks. You approve what changes, and marks people made always stay. Every card takes a few minutes.</p>
      )}
      {nothing && !error && <p className={styles.note}>{done.size ? "That was everything for these cards." : "The marks on these cards agree with their wording."}</p>}

      <Section title="Clear" says="New cards, and wording that is nearly always right. Ticked for you." total={clear.length}>
        {grouped(clear).map((group) => <Suggestions key={group.key} group={group} ticked={ticked} onTick={tick} onDismiss={dismiss} onOpen={setOpen} />)}
      </Section>
      <Section title="Needs a look" says="Tick the ones that are right." total={look.length}>
        {grouped(look).map((group) => <Suggestions key={group.key} group={group} ticked={ticked} onTick={tick} onDismiss={dismiss} onOpen={setOpen} />)}
      </Section>
      <Section title="Marks people made" says="The wording says something else. These only change on the card itself." total={people.length}>
        <Rows>
          {people.map(({ card, differs }) => (
            <li key={`${card.id}:${differs.mark}`} className={styles.tip}>
              <CardName card={card} onOpen={setOpen} />
              <span className={styles.what}>{markName(differs.mark)}, {RELATION[differs.relation]}</span>
              <span className={styles.line}>{differs.says}</span>
            </li>
          ))}
        </Rows>
      </Section>
      <Section title="Can't tell" says="No marks yet, and no rule knows the wording. Open a card to mark it." total={puzzling.length}>
        <Rows>
          {puzzling.map((card) => <li key={card.id} className={styles.tip}><CardName card={card} onOpen={setOpen} /></li>)}
        </Rows>
      </Section>

      {checks.length > 0 && (
        <section className={styles.family} aria-label="Saved checks">
          <div className={styles.familyHead}><h2>Saved checks</h2></div>
          <ul className={styles.list}>
            {checks.map((check) => (
              <li key={check.name} className={styles.saved}>
                <span className={styles.name}>{new Date(check.saved_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>
                <span className={styles.hint}>{count(check.marks, "mark")}</span>
                <Button kind="menu" className={styles.edit} disabled={saving} aria-label={`Undo ${count(check.marks, "mark")}`} onClick={() => void undo(check)}>Undo</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(approved.length > 0 || saving) && (
        <div className={styles.approve}>
          <span className={styles.note}>{running ? "You can approve once the check ends or you stop it." : "Marks people made stay as they are."}</span>
          <Button kind="main" disabled={saving || running} onClick={() => void approve()}>{saving ? "Saving…" : `Approve ${count(approved.length, "mark")}`}</Button>
        </div>
      )}

      {open && (
        <Suspense fallback={null}>
          <CardInspectorModal scryfallId={open.scryfallId} name={open.name} onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </div>
  );
}

function Section({ title, says, total, children }: { title: string; says: string; total: number; children: React.ReactNode }) {
  if (!total) return null;
  return (
    <section className={styles.family} aria-label={title}>
      <div className={styles.familyHead}>
        <h2>{title}</h2>
        <span className={styles.note}>{total.toLocaleString()}</span>
      </div>
      <p className={`${styles.note} ${styles.info}`}>{says}</p>
      {children}
    </section>
  );
}

function CardName({ card, onOpen }: { card: CheckedCard; onOpen: OpenCard }) {
  return <Button kind="menu" className={styles.card} onClick={() => onOpen(card)}>{card.name}</Button>;
}

/** A long list, a part at a time. */
function Rows({ children }: { children: React.ReactNode[] }) {
  const [shown, setShown] = useState(ROWS);
  return (
    <ul className={styles.list}>
      {children.slice(0, shown)}
      {children.length > shown && <li><Button kind="menu" className={styles.more} onClick={() => setShown(shown + ROWS)}>Show more ({(children.length - shown).toLocaleString()} left)</Button></li>}
    </ul>
  );
}

function Suggestions({ group, ticked, onTick, onDismiss, onOpen }: { group: Group; ticked: (item: Item) => boolean; onTick: (items: Item[], on: boolean) => void; onDismiss: (item: Item) => Promise<void>; onOpen: OpenCard }) {
  const [open, setOpen] = useState(false);
  const on = group.items.filter(ticked).length;
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        <input
          type="checkbox"
          aria-label={`${group.title}: ${group.why}, all ${group.items.length}`}
          checked={on === group.items.length}
          ref={(box) => {
            if (box) box.indeterminate = on > 0 && on < group.items.length;
          }}
          onChange={() => onTick(group.items, on < group.items.length)}
        />
        <Button kind="menu" className={styles.groupName} aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className={styles.name}>{group.title}</span>
          <span className={styles.hint}>{group.why}</span>
          <span className={styles.count}>{count(group.items.length, "card")}</span>
        </Button>
      </div>
      {open && (
        <Rows>
          {group.items.map((item) => (
            <li key={item.key} className={styles.tip}>
              <input type="checkbox" aria-label={`${item.card.name}: ${group.title}`} checked={ticked(item)} onChange={(e) => onTick([item], e.target.checked)} />
              <CardName card={item.card} onOpen={onOpen} />
              <span className={styles.what}>{whatHappens(item.tip)}</span>
              <span className={styles.line}>{item.tip.line || item.tip.why}</span>
              <Button kind="menu" className={styles.wrong} aria-label={`Not right: ${group.title} on ${item.card.name}`} onClick={() => void onDismiss(item)}>Not right</Button>
            </li>
          ))}
        </Rows>
      )}
    </div>
  );
}
