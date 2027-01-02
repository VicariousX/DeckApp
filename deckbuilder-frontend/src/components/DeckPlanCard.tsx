import { useId, useMemo, useState, type ReactNode } from "react";
import { useCatalog } from "../hooks/useCatalog";
import { comboPlan, combosIn, mechanicPlan, themeName, themeNamed, type ComboPlan, type MarkedCombo } from "../lib/comboPlan";
import type { ComboCard, ComboLock } from "../lib/combos";
import { deckSynergy } from "../lib/deckSynergy";
import { kindOf } from "../lib/links";
import { PICKABLE } from "../lib/suggest";
import type { TakenOut } from "../lib/takenOut";
import type { CommunityMark } from "../lib/synergy/engine";
import { useDeckPlan, type DeckPlan } from "../services/deckPlan";
import { ComboMarks } from "./ComboMarks";
import { Cards, ComboChips } from "./DeckSynergyCard";
import styles from "./DeckSynergyCard.module.css";

type Props = {
  userId: string | null;
  deckId: string;
  cards: ComboCard[];
  marks: CommunityMark[] | null;
  /** Every link of the person's, and the ones that touch this deck. */
  mine: ComboLock[];
  near: ComboLock[];
  /** What the person took out of suggestions. */
  out?: TakenOut[];
  onUpdate: (id: string, change: (combo: ComboLock) => ComboLock) => void;
  onOpen?: (card: ComboCard) => void;
  onCombo?: (id: string) => void;
};

const MODES: { id: DeckPlan["mode"]; label: string }[] = [
  { id: "combo", label: "A combo" },
  { id: "mechanic", label: "A mechanic" },
  { id: "none", label: "Not defined" },
];

/** What a deck is built around, and how much of it helps with that. */
export function DeckPlanCard({ userId, deckId, cards, marks, mine, near, out, onUpdate, onOpen, onCombo }: Props) {
  const { plan, save } = useDeckPlan(userId, deckId);
  return (
    <section className={styles.card} aria-labelledby="deck-plan">
      <h3 id="deck-plan" className={styles.title}>What it’s built around</h3>
      <div className={`btn-group ${styles.modes}`} role="group" aria-labelledby="deck-plan">
        {MODES.map((mode) => (
          <button key={mode.id} type="button" className="btn-choice" aria-pressed={plan.mode === mode.id} onClick={() => save({ ...plan, mode: mode.id })}>{mode.label}</button>
        ))}
      </div>
      {plan.mode === "none" && <p className={styles.note}>Pick a combo or a mechanic to see how much of the deck helps with it. A deck doesn’t need one, and the synergy score works without it.</p>}
      {plan.mode === "combo" && <Combos {...{ cards, marks, mine, near, onUpdate, onOpen }} picked={plan.combos} onPick={(combos) => save({ ...plan, combos })} />}
      {plan.mode === "mechanic" && <Mechanics {...{ cards, marks, mine, out, onOpen, onCombo }} picked={plan.mechanics} onPick={(mechanics) => save({ ...plan, mechanics })} />}
    </section>
  );
}

type Picking = { picked: string[]; onPick: (ids: string[]) => void };

function Combos({ cards, marks, mine, near, onUpdate, onOpen, picked, onPick }: Omit<Props, "userId" | "deckId"> & Picking) {
  const catalog = useCatalog();
  // The ones most of the deck helps with come first.
  const around = useMemo(
    () => mine.filter((combo) => picked.includes(combo.id)).map((combo) => ({ combo, plan: comboPlan(cards, marks ?? [], combo, mine) })).sort((a, b) => b.plan.share - a.plan.share || a.combo.name.localeCompare(b.combo.name)),
    [cards, marks, mine, picked, catalog]
  );
  const rest = useMemo(() => {
    const share = new Map(near.map((combo) => [combo.id, comboPlan(cards, marks ?? [], combo, mine).share]));
    return near.filter((combo) => !picked.includes(combo.id)).sort((a, b) => share.get(b.id)! - share.get(a.id)! || a.name.localeCompare(b.name));
  }, [cards, marks, mine, near, picked, catalog]);
  const group = (kind: "combo" | "synergy") => rest.filter((combo) => kindOf(combo) === kind);
  return (
    <>
      {!around.length && !rest.length && <p className={styles.note}>None of your combos share a card with this deck yet. Make one on the Combos tab, then pick it here.</p>}
      {marks && around.map(({ combo, plan }) => (
        <OneCombo key={combo.id} combo={combo} plan={plan} onUpdate={onUpdate} onOpen={onOpen} onDrop={() => onPick(picked.filter((id) => id !== combo.id))} />
      ))}
      {rest.length > 0 && (
        <select className={styles.pick} value="" aria-label="Pick a combo this deck is built around" onChange={(e) => e.target.value && onPick([...picked, e.target.value])}>
          <option value="">{around.length ? "Add another combo" : "Pick a combo"}</option>
          {(["combo", "synergy"] as const).map((kind) => group(kind).length > 0 && (
            <optgroup key={kind} label={kind === "combo" ? "Combos" : "Other synergies"}>
              {group(kind).map((combo) => <option key={combo.id} value={combo.id}>{combo.name || "Untitled"}</option>)}
            </optgroup>
          ))}
        </select>
      )}
    </>
  );
}

function Mechanics({ cards, marks, mine, out, onOpen, onCombo, picked, onPick }: Pick<Props, "cards" | "marks" | "mine" | "out" | "onOpen" | "onCombo"> & Picking) {
  const [text, setText] = useState("");
  const list = useId();
  const catalog = useCatalog();
  const leans = useMemo(() => {
    if (!marks) return [];
    const { themes, minor } = deckSynergy(cards, marks, mine, out);
    return [...themes, ...minor].slice(0, 5);
  }, [cards, marks, mine, out, catalog]);
  const plans = useMemo(
    () => (marks ? picked.map((id) => ({ id, plan: mechanicPlan(cards, marks, id), combos: combosIn(id, mine, cards) })).sort((a, b) => b.plan.share - a.plan.share || themeName(a.id).localeCompare(themeName(b.id))) : []),
    [cards, marks, mine, picked, catalog]
  );
  const offers = leans.filter((theme) => !picked.includes(theme.id));
  function look(next: string, enter: boolean) {
    const id = themeNamed(next, enter);
    setText(id ? "" : next);
    if (id && !picked.includes(id)) onPick([...picked, id]);
  }
  return (
    <>
      {plans.map(({ id, plan, combos }) => (
          <Plan key={id} name={themeName(id)} share={plan.share} onDrop={() => onPick(picked.filter((item) => item !== id))} says={`${plan.helping} of ${plan.cards} nonland cards cause it or benefit from it.`}>
            <Group title="Cause" cards={plan.feeds} combos={combos.feeds} onOpen={onOpen} onCombo={onCombo} />
            <Group title="Benefit" cards={plan.gains} combos={combos.gains} onOpen={onOpen} onCombo={onCombo} />
          </Plan>
      ))}
      <div className={styles.adding}>
        <input
          className={styles.pick}
          value={text}
          list={list}
          placeholder={picked.length ? "Add another mechanic" : "Type a mechanic"}
          aria-label="A mechanic this deck is built around"
          onChange={(e) => look(e.target.value, false)}
          onKeyDown={(e) => e.key === "Enter" && look(text, true)}
        />
        <datalist id={list}>{PICKABLE.filter((theme) => !theme.retired).map((theme) => <option key={theme.id} value={theme.name} />)}</datalist>
        {offers.length > 0 && <span className={styles.note}>Found in this deck</span>}
        {offers.map((theme) => <button key={theme.id} type="button" className={`btn-action ${styles.chip}`} onClick={() => onPick([...picked, theme.id])}>{theme.name}</button>)}
      </div>
    </>
  );
}

function OneCombo({ combo, plan, onUpdate, onOpen, onDrop }: Pick<Props, "onUpdate" | "onOpen"> & { combo: ComboLock; plan: ComboPlan; onDrop: () => void }) {
  return (
    <Plan
      name={combo.name || "Untitled"}
      share={plan.share}
      onDrop={onDrop}
      says={`${plan.helping} of ${plan.cards} nonland cards help make it happen.${plan.ready ? "" : " The deck doesn’t have every part of it yet."}`}
      side={
        <>
          <ComboMarks combo={combo} guess={plan.guess} onUpdate={(change) => onUpdate(combo.id, change)} />
          <Group title="Benefit from it" note="Not in the percentage, since they don’t make it happen." cards={plan.payoffs} onOpen={onOpen} />
        </>
      }
    >
      <Group title="Pieces" cards={plan.pieces} onOpen={onOpen} />
      <Group title="May find a piece" cards={plan.finds} onOpen={onOpen} />
      <Group title="Linked to it by you" cards={plan.linked} onOpen={onOpen} />
      <Group title="Cause what it benefits from" cards={plan.feeds} onOpen={onOpen} />
    </Plan>
  );
}

function Plan({ name, share, says, onDrop, side, children }: { name: string; share: number; says: string; onDrop: () => void; side?: ReactNode; children: ReactNode }) {
  return (
    <article className={styles.plan}>
      <header className={styles.head}>
        <h4 className={styles.planName}>{name}</h4>
        <button type="button" className={`btn-menu ${styles.more}`} aria-label={`Remove ${name}`} onClick={onDrop}>Remove</button>
      </header>
      <div className={styles.top}>
        <strong className={styles.score}>{share}%</strong>
        <div className={styles.about}>
          <div className={styles.scale} aria-hidden="true"><i className={styles.fill} style={{ width: `${share}%` }} /></div>
          <p className={styles.note}>{says}</p>
        </div>
      </div>
      <div className={side ? styles.columns : undefined}>
        <div className={styles.block}>{children}</div>
        {side && <div className={styles.block}>{side}</div>}
      </div>
    </article>
  );
}

function Group({ title, note, cards, combos = [], onOpen, onCombo }: { title: string; note?: string; cards: ComboCard[]; combos?: MarkedCombo[] } & Pick<Props, "onOpen" | "onCombo">) {
  if (!cards.length && !combos.length) return null;
  return (
    <div className={styles.block}>
      <h5 className={styles.heading}>{title} ({cards.length})</h5>
      {note && <p className={styles.note}>{note}</p>}
      <ComboChips combos={combos} onCombo={onCombo} />
      <Cards cards={cards} onOpen={onOpen} />
    </div>
  );
}
