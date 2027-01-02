import { useMemo, useState } from "react";
import type { ComboLock } from "../lib/combos";
import { SIDE, dealtIds, isMutual, suggestFor, takeApart, takeOutOf, takenName, type Settled, type Suggestion } from "../lib/suggest";
import { isAboutPairs, takenKey, type TakenOut } from "../lib/takenOut";
import { learnedFrom, leftOut, type Taste } from "../lib/taste";
import { takenOutStore, useTakenOut } from "../services/takenOutStore";
import type { DeckCard } from "../types/deck";
import { linkCardOf } from "../utils/linkCard";
import { useCatalog } from "./useCatalog";
import { useAcceptedMarks, useWording } from "./useSynergyData";

/** More at once than this hides the person's own links. The next one comes up as one is dealt with. */
const AT_ONCE = 8;
const SHOW = "deckapp.suggest.show";
/** Kept in one deck is kept in all of them. Hidden is only about the deck it was hidden in. */
const KEPT = "deckapp.suggest.kept";
const HIDDEN = "deckapp.suggest.hidden.";
/** Cards left out of a theme when it was kept with changes. That is about the theme, so it holds in every deck. */
const DROPPED = "deckapp.suggest.dropped";
const NONE: { oracle_id: string; name: string }[] = [];

/** A card of this deck that was taken out of a suggestion, in any deck, or two that were taken apart. */
export type TakenCard = TakenOut & { name: string; from: string };

type Dealt = { kept: Settled; hidden: Settled; dropped: Settled };

function read(key: string): Settled {
  try {
    return (JSON.parse(localStorage.getItem(key) || "null") as Settled | null) ?? {};
  } catch {
    return {};
  }
}

const load = (deckId: string): Dealt => ({ kept: read(KEPT), hidden: read(HIDDEN + deckId), dropped: read(DROPPED) });

/** What was kept and hidden so far, in this deck and the others this browser knows. */
function tasteOf(deckId: string | null, { kept, hidden, dropped }: Dealt): Taste {
  const count: Record<string, number> = {};
  const others = Object.keys(localStorage).filter((key) => key.startsWith(HIDDEN) && key !== HIDDEN + deckId);
  for (const decks of [hidden, ...others.map(read)]) for (const theme of Object.keys(decks)) count[theme] = (count[theme] ?? 0) + 1;
  return { kept: new Set(Object.keys(kept)), hidden: count, dropped };
}

/** Only what was shown is dealt with. The cards left out come up next. */
const join = (into: Settled, suggestion: Suggestion, seen: ComboLock): Settled => {
  const cards = seen.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase()));
  return { ...into, ...Object.fromEntries(dealtIds(suggestion, seen).map((id) => [id, [...new Set([...(into[id] ?? []), ...cards])]])) };
};

/**
 * Synergies the deck's own cards suggest by their marks. Nothing is read until `open`, and then only
 * the marks and the text of this deck's cards, and the marks of cards that were taken out before.
 * What was hidden is remembered in this browser.
 */
export function useDeckSuggestions(userId: string | null, deckId: string | null, cards: DeckCard[], mine: ComboLock[], open: boolean) {
  const [on, setOn] = useState(() => localStorage.getItem(SHOW) !== "0");
  const [held, setHeld] = useState<{ deck: string | null; dealt: Dealt }>({ deck: null, dealt: load("") });
  if (held.deck !== deckId) setHeld({ deck: deckId, dealt: load(deckId ?? "") });
  const { dealt } = held;
  /** How many cards a side a theme shows, where more were asked for, and how many suggestions there are at once. */
  const [wide, setWide] = useState<Record<string, number>>({});
  const [every, setEvery] = useState(false);

  const played = useMemo(() => cards.filter((card) => card.board === "main" || card.board === "commander"), [cards]);
  const out = useTakenOut(userId, open);
  const marked = useMemo(() => [...played, ...learnedFrom(out).map((oracle_id) => ({ oracle_id }))], [played, out]);
  const { marks, error, busy, refresh } = useAcceptedMarks(open ? marked : NONE);
  // The text settles the order, so the list waits for it instead of moving about.
  const { reasons, done: worded } = useWording(open ? played : NONE);

  const catalog = useCatalog();
  const found = useMemo(() => {
    if (!open || !marks || !worded) return [];
    const settled = { ...dealt.kept };
    for (const [id, was] of Object.entries(dealt.hidden)) settled[id] = [...(settled[id] ?? []), ...was];
    return suggestFor(played.map((card) => ({ card: linkCardOf(card), cmc: card.cmc ?? 0 })), marks, mine, settled, wide, reasons ?? undefined, out, tasteOf(deckId, dealt));
  }, [open, marks, worded, reasons, played, mine, dealt, wide, out, catalog, deckId]);
  const list = useMemo(() => (on ? found.slice(0, every ? undefined : AT_ONCE) : []), [on, found, every]);

  const taken = useMemo((): TakenCard[] => {
    const names = new Map(played.map((card) => [card.oracle_id.toLowerCase(), card.name]));
    // A pair that was kept apart is only about this deck when both are in it.
    return out.flatMap((item) => {
      const name = names.get(item.card);
      const beside = item.beside.flatMap((id) => names.get(id) ?? []);
      if (!name || (isAboutPairs(item) && !beside.length)) return [];
      return [{ ...item, name: isAboutPairs(item) ? `${name} with ${beside.join(", ")}` : name, from: takenName(item) }];
    });
  }, [out, played, catalog]);

  /** Returns the way back. */
  function deal(next: Dealt) {
    hold(next);
    return () => hold(dealt);
  }
  function hold(next: Dealt) {
    setHeld({ deck: deckId, dealt: next });
    try {
      localStorage.setItem(KEPT, JSON.stringify(next.kept));
      localStorage.setItem(DROPPED, JSON.stringify(next.dropped));
      localStorage.setItem(HIDDEN + deckId, JSON.stringify(next.hidden));
    } catch {
      /* a full browser store only means it is suggested again */
    }
  }

  /** Says that something in a suggestion is wrong, and returns the way back. */
  function say(item: TakenOut) {
    if (!userId) return () => {};
    const store = takenOutStore(userId);
    const was = out.find((one) => takenKey(one) === takenKey(item));
    store.takeOut(item);
    return () => {
      store.putBack(item);
      if (was) store.takeOut(was);
    };
  }

  return {
    on,
    list,
    /** What the cards' text says about why they are linked. Null while it can't be read. */
    reasons,
    total: found.length,
    loading: open && !error && (!marks || !worded) && played.length > 0,
    failed: Boolean(error) && !marks,
    hidden: Object.keys(dealt.hidden).length,
    toggle: () => {
      localStorage.setItem(SHOW, on ? "0" : "1");
      setOn(!on);
    },
    /** `made` is the link it became, where the person changed it first. */
    kept: (suggestion: Suggestion, made?: ComboLock) => {
      const without = made && !isMutual(suggestion) ? leftOut(suggestion.combo, made) : [];
      setWide((now) => ({ ...now, [suggestion.id]: SIDE }));
      return deal({ ...dealt, kept: join(dealt.kept, suggestion, suggestion.combo), dropped: without.length ? { ...dealt.dropped, [suggestion.id]: [...new Set([...(dealt.dropped[suggestion.id] ?? []), ...without])] } : dealt.dropped });
    },
    /** Shows the next few cards of one suggestion, or all of them. */
    widen: (suggestion: Suggestion, all: boolean) => setWide((now) => ({ ...now, [suggestion.id]: all ? Infinity : (now[suggestion.id] ?? SIDE) + SIDE })),
    every,
    showEvery: () => setEvery(!every),
    hide: (suggestion: Suggestion) => deal({ ...dealt, hidden: join(dealt.hidden, suggestion, suggestion.whole) }),
    /** Cards that don't belong in a suggestion. That holds in every deck. Taking one out returns the way back. */
    taken,
    takeOut: (suggestion: Suggestion, card: string) => say(takeOutOf(suggestion, card)),
    /** Two cards that don't go together in it. The rest of it stays. */
    takeApart: (suggestion: Suggestion, from: string, to: string) => say(takeApart(suggestion, from, to)),
    putBack: (item: TakenOut) => {
      if (userId) takenOutStore(userId).putBack(item);
    },
    busy,
    refresh,
    unhide: () => deal({ ...dealt, hidden: {} }),
  };
}
