import { useEffect, useMemo, useState } from "react";
import { getCardPrefs } from "../lib/cardPrefs";
import { forgetNewCards, readNewCards, type NewCard } from "../services/newCards";
import type { DeckCard } from "../types/deck";

const NONE: ReadonlySet<string> = new Set();
/** The deck on screen can be an older copy at first. After this, whatever is there is what gets reviewed. */
const CATCH_UP_MS = 2500;

export type NewCardItem = { card: DeckCard; added: number };

/**
 * Cards that came into this deck from other pages since it was last opened.
 * The marks stay for this visit. The list is let go once it was gone over, or at once without a review.
 */
export function useNewCards(deckId: string | null, ownerId: string | null, cards: DeckCard[]) {
  const [found, setFound] = useState<{ deckId: string; list: NewCard[]; review: boolean } | null>(null);
  const [rows, setRows] = useState<{ deckId: string; items: NewCardItem[] } | null>(null);
  const [marks] = useState(() => getCardPrefs().markNew);

  useEffect(() => {
    if (!deckId || !ownerId) return;
    let gone = false;
    void readNewCards(ownerId, deckId).then((list) => {
      if (gone || !list.length) return;
      const review = getCardPrefs().reviewNew;
      setFound({ deckId, list, review });
      if (!review) void forgetNewCards(ownerId, deckId);
    });
    return () => {
      gone = true;
    };
  }, [deckId, ownerId]);

  const current = found?.deckId === deckId ? found : null;

  useEffect(() => {
    if (!current?.review || !deckId || !ownerId || rows?.deckId === deckId) return;
    const items = current.list.flatMap((item) => {
      const card = cards.find((row) => row.oracle_id.toLowerCase() === item.oracle && row.board === item.board);
      return card ? [{ card, added: Math.min(item.quantity, card.quantity) }] : [];
    });
    const timer = window.setTimeout(
      () => {
        setRows({ deckId, items });
        if (!items.length) void forgetNewCards(ownerId, deckId);
      },
      items.length === current.list.length ? 0 : CATCH_UP_MS
    );
    return () => window.clearTimeout(timer);
  }, [current, cards, rows, deckId, ownerId]);

  const keys = useMemo(
    () => (marks && current ? new Set(current.list.map((card) => `${card.oracle}:${card.board}`)) : NONE),
    [marks, current]
  );

  function finish() {
    if (!deckId || !ownerId) return;
    setRows({ deckId, items: [] });
    void forgetNewCards(ownerId, deckId);
  }

  return { keys, review: rows?.deckId === deckId ? rows.items : [], finish };
}
