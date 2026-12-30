import { useMemo, useState } from "react";
import type { ComboLock } from "../lib/combos";
import { suggestFor, type Settled, type Suggestion } from "../lib/suggest";
import type { DeckCard } from "../types/deck";
import { linkCardOf } from "../utils/linkCard";
import { useAcceptedMarks } from "./useSynergyData";

/** More at once than this hides the person's own links. The next one comes up as one is dealt with. */
const AT_ONCE = 8;
const SHOW = "deckapp.suggest.show";
/** Kept in one deck is kept in all of them. Hidden is only about the deck it was hidden in. */
const KEPT = "deckapp.suggest.kept";
const HIDDEN = "deckapp.suggest.hidden.";
const NONE: DeckCard[] = [];

type Dealt = { kept: Settled; hidden: Settled };

function read(key: string): Settled {
  try {
    return (JSON.parse(localStorage.getItem(key) || "null") as Settled | null) ?? {};
  } catch {
    return {};
  }
}

const load = (deckId: string): Dealt => ({ kept: read(KEPT), hidden: read(HIDDEN + deckId) });

const join = (into: Settled, { id, all }: Suggestion): Settled => ({ ...into, [id]: [...new Set([...(into[id] ?? []), ...all])] });

/**
 * Synergies the deck's own cards suggest by their marks. Nothing is read until `open`, and then only
 * the marks of this deck's cards. What was hidden is remembered in this browser.
 */
export function useDeckSuggestions(deckId: string | null, cards: DeckCard[], mine: ComboLock[], open: boolean) {
  const [on, setOn] = useState(() => localStorage.getItem(SHOW) !== "0");
  const [held, setHeld] = useState<{ deck: string | null; dealt: Dealt }>({ deck: null, dealt: load("") });
  if (held.deck !== deckId) setHeld({ deck: deckId, dealt: load(deckId ?? "") });
  const { dealt } = held;

  const played = useMemo(() => cards.filter((card) => card.board === "main" || card.board === "commander"), [cards]);
  const { marks, error } = useAcceptedMarks(open ? played : NONE);

  const found = useMemo(() => {
    if (!open || !marks) return [];
    const settled = { ...dealt.kept };
    for (const [id, was] of Object.entries(dealt.hidden)) settled[id] = [...(settled[id] ?? []), ...was];
    return suggestFor(played.map((card) => ({ card: linkCardOf(card), cmc: card.cmc ?? 0 })), marks, mine, settled);
  }, [open, marks, played, mine, dealt]);
  const list = useMemo(() => (on ? found.slice(0, AT_ONCE) : []), [on, found]);

  function deal(next: Dealt) {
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
    loading: open && !marks && !error && played.length > 0,
    failed: Boolean(error) && !marks,
    hidden: Object.keys(dealt.hidden).length,
    toggle: () => {
      localStorage.setItem(SHOW, on ? "0" : "1");
      setOn(!on);
    },
    kept: (suggestion: Suggestion) => deal({ ...dealt, kept: join(dealt.kept, suggestion) }),
    hide: (suggestion: Suggestion) => deal({ ...dealt, hidden: join(dealt.hidden, suggestion) }),
    unhide: () => deal({ ...dealt, hidden: {} }),
  };
}
