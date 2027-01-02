import { useMemo, useState } from "react";
import type { ComboLock } from "../lib/combos";
import { SIDE, dealtIds, suggestFor, takeOutOf, takenName, type Settled, type Suggestion } from "../lib/suggest";
import { LOOP, takenKey, type TakenOut } from "../lib/takenOut";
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
const NONE: DeckCard[] = [];

/** A card of this deck that was taken out of a suggestion, in any deck. */
export type TakenCard = TakenOut & { name: string; from: string };

type Dealt = { kept: Settled; hidden: Settled };

function read(key: string): Settled {
  try {
    return (JSON.parse(localStorage.getItem(key) || "null") as Settled | null) ?? {};
  } catch {
    return {};
  }
}

const load = (deckId: string): Dealt => ({ kept: read(KEPT), hidden: read(HIDDEN + deckId) });

/** Only what was shown is dealt with. The cards left out come up next. */
const join = (into: Settled, suggestion: Suggestion, seen: ComboLock): Settled => {
  const cards = seen.columns.flatMap((column) => column.cards.map((card) => card.oracle_id.toLowerCase()));
  return { ...into, ...Object.fromEntries(dealtIds(suggestion, seen).map((id) => [id, [...new Set([...(into[id] ?? []), ...cards])]])) };
};

/**
 * Synergies the deck's own cards suggest by their marks. Nothing is read until `open`, and then only
 * the marks and the text of this deck's cards. What was hidden is remembered in this browser.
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
  const { marks, error, busy, refresh } = useAcceptedMarks(open ? played : NONE);
  // The text settles the order, so the list waits for it instead of moving about.
  const { agrees, done: worded } = useWording(open ? played : NONE);

  const out = useTakenOut(userId, open);
  const catalog = useCatalog();
  const found = useMemo(() => {
    if (!open || !marks || !worded) return [];
    const settled = { ...dealt.kept };
    for (const [id, was] of Object.entries(dealt.hidden)) settled[id] = [...(settled[id] ?? []), ...was];
    return suggestFor(played.map((card) => ({ card: linkCardOf(card), cmc: card.cmc ?? 0 })), marks, mine, settled, wide, agrees ?? undefined, out);
  }, [open, marks, worded, agrees, played, mine, dealt, wide, out, catalog]);
  const list = useMemo(() => (on ? found.slice(0, every ? undefined : AT_ONCE) : []), [on, found, every]);

  const taken = useMemo((): TakenCard[] => {
    const names = new Map(played.map((card) => [card.oracle_id.toLowerCase(), card.name]));
    // A pair that was kept apart is only about this deck when both are in it.
    return out.flatMap((item) => (names.has(item.card) && (item.theme !== LOOP || item.beside.some((id) => names.has(id))) ? [{ ...item, name: names.get(item.card)!, from: takenName(item) }] : []));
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
      localStorage.setItem(HIDDEN + deckId, JSON.stringify(next.hidden));
    } catch {
      /* a full browser store only means it is suggested again */
    }
  }

  return {
    on,
    list,
    total: found.length,
    loading: open && !error && (!marks || !worded) && played.length > 0,
    failed: Boolean(error) && !marks,
    hidden: Object.keys(dealt.hidden).length,
    toggle: () => {
      localStorage.setItem(SHOW, on ? "0" : "1");
      setOn(!on);
    },
    kept: (suggestion: Suggestion) => {
      setWide((now) => ({ ...now, [suggestion.id]: SIDE }));
      return deal({ ...dealt, kept: join(dealt.kept, suggestion, suggestion.combo) });
    },
    /** Shows the next few cards of one suggestion, or all of them. */
    widen: (suggestion: Suggestion, all: boolean) => setWide((now) => ({ ...now, [suggestion.id]: all ? Infinity : (now[suggestion.id] ?? SIDE) + SIDE })),
    every,
    showEvery: () => setEvery(!every),
    hide: (suggestion: Suggestion) => deal({ ...dealt, hidden: join(dealt.hidden, suggestion, suggestion.whole) }),
    /** Cards that don't belong in a suggestion. That holds in every deck. Taking one out returns the way back. */
    taken,
    takeOut: (suggestion: Suggestion, card: string) => {
      if (!userId) return () => {};
      const store = takenOutStore(userId);
      const item = takeOutOf(suggestion, card);
      const was = out.find((one) => takenKey(one) === takenKey(item));
      store.takeOut(item);
      return () => {
        store.putBack(item);
        if (was) store.takeOut(was);
      };
    },
    putBack: (item: TakenOut) => {
      if (userId) takenOutStore(userId).putBack(item);
    },
    busy,
    refresh,
    unhide: () => deal({ ...dealt, hidden: {} }),
  };
}
