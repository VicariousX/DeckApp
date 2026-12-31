import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../Button";
import { ErrorNotice } from "../ErrorNotice";
import styles from "./Marks.module.css";
import { useCatalog } from "../../hooks/useCatalog";
import { mechanicById, type Agency } from "../../lib/mechanics/catalog";
import { voteMark } from "../../services/mechanicMarkService";
import {
  MOST, decideSuggestion, listSuggestions, loadVotesNeeded, reopenSuggestion, saveVotesNeeded, suggestedCards, takeBackVote, tally,
  type SuggestedCard, type SuggestedMark,
} from "../../services/markSuggestions";
import { renderTextWithSymbols } from "../../utils/symbols";

const CardInspectorModal = lazy(() => import("../CardInspectorModal").then((loaded) => ({ default: loaded.CardInspectorModal })));

const RELATION: Record<Agency, string> = { cause: "Cause", benefit: "Benefit", both: "Cause and benefit" };
const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const markName = (id: string) => mechanicById(id)?.name ?? id;

type Props = { userId: string; owner: boolean; onBack: () => void };

/** Marks people suggested or questioned, until enough votes settle them. The owner's answer settles one at once. */
export default function MarkSuggestions({ userId, owner, onBack }: Props) {
  useCatalog();
  const [marks, setMarks] = useState<SuggestedMark[] | null>(null);
  /** By oracle id. Null when the card server has no such card. */
  const [cards, setCards] = useState<ReadonlyMap<string, SuggestedCard | null>>(new Map());
  const [needed, setNeeded] = useState(1);
  const [last, setLast] = useState<{ says: string; undo?: () => void } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<SuggestedCard | null>(null);

  const load = useCallback(async () => {
    const [list, votes] = await Promise.all([listSuggestions(), loadVotesNeeded()]);
    setNeeded(votes);
    if (list.error) return setError(`The suggestions could not be loaded. ${list.error}`);
    setError(null);
    setMarks(list.marks);
    const ids = list.marks.map((mark) => mark.oracle_id.toLowerCase());
    const found = await suggestedCards(ids);
    if (found.error) return setError(`The cards could not be loaded. ${found.error}`);
    setCards(new Map([...ids.map((id) => [id, null] as const), ...found.cards.map((card) => [card.id, card] as const)]));
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void load(), [load]);

  const byCard = useMemo(() => {
    const groups = new Map<string, SuggestedMark[]>();
    for (const mark of marks ?? []) {
      const id = mark.oracle_id.toLowerCase();
      groups.set(id, [...(groups.get(id) ?? []), mark]);
    }
    return [...groups];
  }, [marks]);

  /** Shows `now` in place of `mark`, or takes it off the list, and puts it back when saving fails. */
  async function change(mark: SuggestedMark, now: SuggestedMark | null, save: () => Promise<{ error: string | null }>, says: string, undo?: () => void) {
    const at = marks!.indexOf(mark);
    setMarks((list) => (now ? list!.map((item) => (item.id === mark.id ? now : item)) : list!.filter((item) => item.id !== mark.id)));
    setLast(says ? { says, undo } : null);
    setError(null);
    const { error: failed } = await save();
    if (!failed) return;
    setMarks((list) => (now ? list!.map((item) => (item.id === mark.id ? mark : item)) : [...list!.slice(0, at), mark, ...list!.slice(at)]));
    setLast(null);
    setError(`${markName(mark.mechanic_id)} is still waiting. ${failed}`);
  }

  /** Puts a settled mark back on the list. */
  async function bringBack(mark: SuggestedMark, save: () => Promise<{ error: string | null }>) {
    setLast(null);
    const { error: failed } = await save();
    if (failed) setError(`That could not be undone. ${failed}`);
    else void load();
  }

  function answer(mark: SuggestedMark, fits: boolean) {
    const card = cards.get(mark.oracle_id.toLowerCase())?.name ?? "the card";
    const { standing } = tally(mark);
    const says = `${markName(mark.mechanic_id)} ${fits ? (standing ? "stays" : "approved") : standing ? "removed" : "denied"} on ${card}.`;
    if (owner) return void change(mark, null, () => decideSuggestion(userId, mark.id, fits), says, () => void bringBack(mark, () => reopenSuggestion(mark)));
    const before = mark.votes.find((vote) => vote.user_id === userId);
    const now = { ...mark, votes: [...mark.votes.filter((vote) => vote !== before), { mark_id: mark.id, user_id: userId, kind: fits ? "endorse" as const : "flag" as const }] };
    const { yes, no } = tally(now);
    const settled = Math.abs(yes - no) >= needed;
    void change(mark, settled ? null : now, () => voteMark(userId, mark.id, fits ? "endorse" : "flag"), settled ? says : "", () => void bringBack(mark, () => takeBackVote(userId, mark.id)));
  }

  function takeBack(mark: SuggestedMark) {
    const { standing, raisedBy } = tally(mark);
    const name = markName(mark.mechanic_id);
    if (raisedBy !== userId) return void change(mark, { ...mark, votes: mark.votes.filter((vote) => vote.user_id !== userId) }, () => takeBackVote(userId, mark.id), "");
    // Without the first question there may be a second one, so the list is read again.
    if (standing) return void change(mark, null, () => takeBackVote(userId, mark.id), `You no longer question ${name}.`).then(load);
    void change(mark, null, () => voteMark(userId, mark.id, "flag"), `${name} taken back.`, () => void bringBack(mark, () => takeBackVote(userId, mark.id)));
  }

  async function setNumber(votes: number) {
    const before = needed;
    setNeeded(votes);
    const { error: failed } = await saveVotesNeeded(votes);
    if (failed) {
      setNeeded(before);
      setError(`The number stays at ${before}. ${failed}`);
    } else void load();
  }

  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <Button kind="action" onClick={onBack}>All marks</Button>
        {owner && (
          <label className={styles.votesNeeded}>
            Votes needed
            <select className={styles.input} value={needed} onChange={(e) => void setNumber(Number(e.target.value))}>
              {[...new Set([...NUMBERS, needed])].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className={`${styles.note} ${styles.intro}`}>
        {owner ? "Your own answer settles a suggestion at once." : `${needed === 1 ? "One vote settles" : `A lead of ${needed} votes settles`} a suggestion. Your own suggestions need someone else's vote.`}
      </p>

      <ErrorNotice message={error} onRetry={() => void load()} onDismiss={() => setError(null)} />
      {last && (
        <div className={`${styles.note} ${styles.settled}`} role="status">
          <span>{last.says}</span>
          {last.undo && <Button kind="action" onClick={last.undo}>Undo</Button>}
        </div>
      )}
      {!marks && !error && <p className={styles.note} role="status">Loading suggestions…</p>}
      {marks && !marks.length && (
        <p className={styles.note}>Nothing is waiting for a vote. To suggest a mark or question one, open a card and choose its marks.</p>
      )}

      {byCard.map(([id, list]) => {
        const card = cards.get(id);
        return (
          <section key={id} className={styles.suggested} aria-label={card?.name ?? "Card"}>
            <div className={styles.suggestedHead}>
              {card ? <Button kind="menu" className={styles.suggestedName} onClick={() => setOpen(card)}>{card.name}</Button> : <span className={styles.suggestedName}>{card === null ? "This card could not be found" : "Loading the card…"}</span>}
              {card && <span className={styles.hint}>{card.type}</span>}
            </div>
            {card?.text && <p className={styles.words}>{card.text.split("\n").map((line, n) => <span key={n}>{renderTextWithSymbols(line, 14)}</span>)}</p>}
            <ul>
              {list.map((mark) => <Waiting key={mark.id} mark={mark} card={card?.name ?? "this card"} userId={userId} owner={owner} needed={needed} onAnswer={answer} onTakeBack={takeBack} />)}
            </ul>
          </section>
        );
      })}
      {marks?.length === MOST && <p className={styles.note}>These are the {MOST} oldest. More appear once these are settled.</p>}

      {open && (
        <Suspense fallback={null}>
          <CardInspectorModal
            scryfallId={open.scryfallId}
            name={open.name}
            onClose={() => {
              setOpen(null);
              void load();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

type WaitingProps = { mark: SuggestedMark; card: string; userId: string; owner: boolean; needed: number; onAnswer: (mark: SuggestedMark, fits: boolean) => void; onTakeBack: (mark: SuggestedMark) => void };

function Waiting({ mark, card, userId, owner, needed, onAnswer, onTakeBack }: WaitingProps) {
  const def = mechanicById(mark.mechanic_id);
  const { standing, raisedBy, yes, no } = tally(mark);
  const mine = raisedBy === userId;
  const voted = !mine && mark.votes.find((vote) => vote.user_id === userId);
  const [good, bad] = standing ? ["Keep", "Remove"] : ["Approve", "Deny"];
  const about = `${markName(mark.mechanic_id)} on ${card}`;
  return (
    <li className={styles.waiting}>
      <div className={styles.waitingWhat}>
        <span className={styles.name}>{markName(mark.mechanic_id)}</span>
        <span className={styles.what}>{RELATION[mark.relation]}</span>
        <span className={styles.hint}>{def?.hint}</span>
        <span className={styles.note}>
          {standing ? (mine ? "You questioned this mark." : "Someone questioned this mark.") : mine ? "You suggested this mark." : "Suggested mark."}
          {needed > 1 && ` ${yes} for, ${no} against, ${needed} needed.`}
          {mine && !owner && " It waits for someone else's vote."}
          {voted && ` You voted to ${(voted.kind === "endorse" ? good : bad).toLowerCase()} it.`}
        </span>
      </div>
      <div className={styles.actions}>
        {(owner || (!mine && !voted)) && (
          <>
            <Button kind="main" aria-label={`${good} ${about}`} onClick={() => onAnswer(mark, true)}>{good}</Button>
            <Button kind="action" aria-label={`${bad} ${about}`} onClick={() => onAnswer(mark, false)}>{bad}</Button>
          </>
        )}
        {!owner && (mine || voted) && <Button kind="action" aria-label={`Take back ${about}`} onClick={() => onTakeBack(mark)}>Take back</Button>}
      </div>
    </li>
  );
}
