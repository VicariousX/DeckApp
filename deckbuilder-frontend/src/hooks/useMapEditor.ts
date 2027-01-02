import { useEffect, useMemo, useState } from "react";
import type { ComboCard, ComboLock } from "../lib/combos";
import { isFound } from "../lib/confirmed";
import { isSuggestion, type Suggestion } from "../lib/suggest";
import { applyStep, cutPairs, firstOf, isWhole, planIn, settled, takeOutPlan, type Plan, type Step } from "../lib/web/edit";
import type { Grip, MapPlace } from "./useCardPull";

const SKETCHES = "deckapp.web.sketch.";
const STEPS_BACK = 40;

type Sketches = Record<string, ComboLock>;
type Back = { id: number; says: string; undo: () => void };

export type MapEdits = {
  /** All of the person's links, also the ones that this map leaves out. */
  mine: ComboLock[];
  /** Saves a link, new or changed. */
  onPut: (combo: ComboLock) => void;
  onErase: (id: string) => void;
  /** Makes a suggestion the person's own, with this change to it. */
  adopt?: (suggestion: Suggestion, change: (combo: ComboLock) => ComboLock) => { id: string; undo: () => void };
};

type Guesses = { list: Suggestion[]; takeOut: (item: Suggestion, card: string) => () => void; onHide: (item: Suggestion) => () => void };

function load(id: string): Sketches {
  try {
    return (JSON.parse(localStorage.getItem(SKETCHES + id) || "null") as Sketches | null) ?? {};
  } catch {
    return {};
  }
}

/**
 * Changing links on the map itself. A link that can be kept is saved with every change. One that can't,
 * because it has a single card or nobody said what happens, waits in this browser as a sketch, and until
 * then the saved one stays as it was.
 */
export function useMapEditor(id: string, combos: ComboLock[], editing: boolean, { mine, onPut, onErase, adopt }: MapEdits, guesses?: Guesses) {
  const [held, setHeld] = useState(() => ({ id, sketches: load(id) }));
  if (held.id !== id) setHeld({ id, sketches: load(id) });
  const { sketches } = held;
  const [back, setBack] = useState<Back[]>([]);
  /** The last thing that was done, or why it wasn't, said for a while. */
  const [told, setTold] = useState<{ says: string; id?: number } | null>(null);
  /** Worked on here, so they stay on this map even when they no longer share a card with the deck. */
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [order, setOrder] = useState<string[]>([]);

  useEffect(() => {
    if (!told) return;
    const timer = window.setTimeout(() => setTold(null), 7000);
    return () => window.clearTimeout(timer);
  }, [told]);

  const list = useMemo(() => {
    if (!editing) return combos;
    const shown = new Set(combos.map((combo) => combo.id));
    return [
      ...Object.values(sketches).filter((combo) => !shown.has(combo.id)),
      ...combos.map((combo) => sketches[combo.id] ?? combo),
      ...mine.filter((combo) => touched.has(combo.id) && !shown.has(combo.id) && !sketches[combo.id]),
    ];
  }, [editing, combos, sketches, mine, touched]);

  // Nothing changes places while it is worked on. What is new comes first, and new suggestions last.
  const fresh = editing ? list.filter((combo) => !order.includes(combo.id)).map((combo) => combo.id) : [];
  if (fresh.length) setOrder(order.length ? [...fresh.filter((one) => !isSuggestion(one)), ...order, ...fresh.filter(isSuggestion)] : fresh);
  const ordered = useMemo(() => {
    if (!editing) return list;
    const at = new Map(order.map((one, i) => [one, i]));
    return [...list].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
  }, [editing, list, order]);

  const find = (link: string) => ordered.find((combo) => combo.id === link);
  const guessOf = (link: string) => guesses?.list.find((item) => item.combo.id === link);
  const savedOf = (link: string) => mine.find((combo) => combo.id === link);

  function write(next: (now: Sketches) => Sketches) {
    setHeld((was) => {
      const made = next(was.sketches);
      try {
        if (Object.keys(made).length) localStorage.setItem(SKETCHES + was.id, JSON.stringify(made));
        else localStorage.removeItem(SKETCHES + was.id);
      } catch {
        /* a full browser store only means a sketch is gone after a reload */
      }
      return { ...was, sketches: made };
    });
  }
  const sketch = (link: string, combo: ComboLock | undefined) =>
    write((now) => (combo ? { ...now, [link]: combo } : Object.fromEntries(Object.entries(now).filter(([one]) => one !== link))));

  function did(says: string, undo: () => void) {
    const step = { id: (back.at(-1)?.id ?? 0) + 1, says, undo };
    setBack([...back.slice(1 - STEPS_BACK), step]);
    setTold(step);
  }

  function undo() {
    const last = back.at(-1);
    if (!last) return;
    last.undo();
    setBack(back.slice(0, -1));
    setTold(null);
  }

  /** Keeps what a link has become, as the saved one or as a sketch. */
  function keep(next: ComboLock, says: string) {
    const saved = savedOf(next.id);
    const was = sketches[next.id];
    const whole = isWhole(next);
    if (whole) {
      onPut(saved ? { ...next, name: next.name.trim(), updated_at: new Date().toISOString() } : settled(next));
      if (was) sketch(next.id, undefined);
    } else sketch(next.id, next);
    setTouched((now) => new Set(now).add(next.id));
    did(whole && !saved ? `Saved ${next.name.trim()}` : says, () => {
      sketch(next.id, was);
      if (whole && saved) onPut(saved);
      else if (whole) onErase(next.id);
    });
  }

  /** Changes a link. A suggestion becomes the person's own by that. */
  function change(link: string, next: (combo: ComboLock) => ComboLock, says: string) {
    const guess = guessOf(link);
    if (guess && adopt) {
      const made = adopt(guess, next);
      setOrder((now) => now.map((one) => (one === link ? made.id : one)));
      setTouched((now) => new Set(now).add(made.id));
      did(says, () => {
        made.undo();
        setOrder((now) => now.map((one) => (one === made.id ? link : one)));
      });
      return;
    }
    const combo = find(link);
    const made = combo && next(combo);
    if (made && made !== combo) keep(made, says);
  }

  /** What putting a card somewhere would do. Without editing, a card can only leave a suggestion. */
  function plan(card: ComboCard | undefined, { from }: Grip, place: MapPlace): Plan | null {
    if (!card) return null;
    const source = from ? find(from) : undefined;
    if (!editing) return source && guessOf(source.id) && place.bubble !== from ? takeOutPlan(source) : null;
    if (!place.bubble) {
      if (!source) return { step: { do: "new" }, says: "Start a new link", cards: [] };
      if (isFound(source.id)) return { blocked: "Save this combo first to change it" };
      const last = source.columns.every((part) => part.cards.every((item) => item.oracle_id.toLowerCase() === card.oracle_id.toLowerCase()));
      return last && savedOf(source.id) ? { blocked: "The last card. Delete the link instead" } : takeOutPlan(source);
    }
    const combo = find(place.bubble);
    if (!combo) return null;
    const made = planIn(combo, card, place);
    if (made && isFound(combo.id)) return { blocked: "Save this combo first to change it" };
    if (!made && from !== combo.id) return { blocked: `Already in ${combo.name || "this link"}` };
    return made;
  }

  function perform(card: ComboCard, { from }: Grip, place: MapPlace, made: Plan) {
    if ("blocked" in made) {
      setTold({ says: made.blocked });
      return;
    }
    const { step } = made;
    if (step.do === "new") {
      const link = firstOf(card);
      sketch(link.id, link);
      did("Started a new link", () => sketch(link.id, undefined));
    } else if (step.do === "out") {
      const guess = guessOf(from!);
      const name = find(from!)?.name.trim() || "the link";
      const says = `Took ${card.name} out of ${name}`;
      if (guess) did(says, guesses!.takeOut(guess, card.oracle_id.toLowerCase()));
      else {
        const next = applyStep(find(from!)!, step, card);
        // A sketch with nothing in it is no sketch.
        if (next.columns.some((part) => part.cards.length)) keep(next, says);
        else drop(from!);
      }
    } else change(place.bubble!, (combo) => applyStep(combo, step, card), sayDone(step, card, made.says));
  }

  /** Throws away a sketch. Where it was a change to a saved link, that one shows again. */
  function drop(link: string) {
    const was = sketches[link];
    sketch(link, undefined);
    did(savedOf(link) ? "Back to how it was saved" : "Dropped the unfinished link", () => sketch(link, was));
  }

  return {
    combos: ordered,
    waiting: Object.keys(sketches).length,
    told,
    canUndo: back.length > 0,
    /** Undoing what was just said, and not something from before it. */
    canTakeBack: Boolean(told?.id && told.id === back.at(-1)?.id),
    undo,
    /** Earlier steps can't be undone past something that was changed elsewhere. */
    forget: () => {
      setBack([]);
      setTold(null);
    },
    plan,
    perform,
    drop,
    isSketch: (link: string) => Boolean(sketches[link]),
    isSaved: (link: string) => Boolean(savedOf(link)),
    find,
    rename: (link: string, name: string) => {
      const text = name.trim();
      if (text && text !== find(link)?.name) change(link, (combo) => ({ ...combo, name: text }), `Renamed to ${text}`);
    },
    accept: (link: string) => change(link, (combo) => combo, `Kept ${find(link)?.name}`),
    hide: (link: string) => {
      const guess = guessOf(link);
      if (guess) did(`Hid ${guess.combo.name}`, guesses!.onHide(guess));
    },
    remove: (link: string) => {
      const saved = savedOf(link);
      if (!saved) return;
      const was = sketches[link];
      onErase(link);
      sketch(link, undefined);
      did(`Deleted ${saved.name}`, () => {
        onPut(saved);
        sketch(link, was);
      });
    },
    /** Says that these cards don't go with those. */
    cut: (link: string, these: string[], those: string[]) => {
      const combo = find(link);
      if (!combo || guessOf(link) || isFound(link)) return;
      const next = cutPairs(combo, these, those);
      if (next) keep(next, "Cut. Those no longer go together");
      else setTold({ says: "That is the only way it works. Pull a card out instead" });
    },
  };
}

export type MapEditor = ReturnType<typeof useMapEditor>;

function sayDone(step: Step, card: ComboCard, says: string): string {
  return step.do === "pair" || step.do === "both" ? says : `Added ${card.name}`;
}
