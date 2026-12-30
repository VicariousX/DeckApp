import { useMemo, useState } from "react";
import type { ComboLock } from "../lib/combos";
import { suggestFor, type Settled, type Suggestion } from "../lib/suggest";
import type { DeckCard } from "../types/deck";
import { linkCardOf } from "../utils/linkCard";
import { useAcceptedMarks } from "./useSynergyData";

/** More at once than this hides the person's own links. The next one comes up as one is dealt with. */
const AT_ONCE = 8;
const SHOW = "deckapp.suggest.show";
const SETTLED = "deckapp.suggest.settled.";
const NONE: DeckCard[] = [];

type Dealt = { kept: Settled; hidden: Settled };

function load(deckId: string): Dealt {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTLED + deckId) || "null") as Partial<Dealt> | null;
    return { kept: saved?.kept ?? {}, hidden: saved?.hidden ?? {} };
  } catch {
    return { kept: {}, hidden: {} };
  }
}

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
      localStorage.setItem(SETTLED + deckId, JSON.stringify(next));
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
