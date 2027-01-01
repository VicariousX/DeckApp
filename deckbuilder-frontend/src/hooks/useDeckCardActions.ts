import type { Dispatch, SetStateAction } from "react";
import { findCard, moveToBoard, setQuantity } from "../lib/deck/deckState";
import type { DeckBoard, DeckCard } from "../types/deck";
import type { DeckToken } from "../lib/deck/deckTokens";
import type { DeckSession } from "../services/deckSession";

type Deps = {
  session: DeckSession | null;
  isOwner: boolean;
  panel: string;
  deckTokens: DeckToken[];
  setDeckTokens: Dispatch<SetStateAction<DeckToken[]>>;
  deckId: string | undefined;
  saveDeckTokens: (id: string, list: DeckToken[], owner: boolean) => void;
  /** Keep a restore point under this name. */
  snapshot: (label: string) => void;
};

/** The edits offered by the card menu, the inspector and the drawers. */
export function useDeckCardActions({
  session,
  isOwner,
  panel,
  deckTokens,
  setDeckTokens,
  deckId,
  saveDeckTokens,
  snapshot,
}: Deps) {
  function isToken(card: DeckCard) {
    return panel === "tokens" || deckTokens.some((t) => t.id === card.id);
  }

  function setTokenQuantity(card: DeckCard, next: number) {
    setDeckTokens((prev) => {
      const nextList =
        next <= 0
          ? prev.filter((t) => t.id !== card.id)
          : prev.map((t) => (t.id === card.id ? { ...t, quantity: next } : t));
      if (deckId) saveDeckTokens(deckId, nextList, isOwner);
      return nextList;
    });
  }

  /** The card as it is now. The one on screen can be a tap behind. */
  function live(card: DeckCard) {
    return session ? findCard(session.cards, card) : undefined;
  }

  function applyQuantity(card: DeckCard, next: number) {
    if (!isOwner) return;
    if (isToken(card)) {
      setTokenQuantity(card, next);
      return;
    }
    const row = live(card);
    if (row) session?.edit((cards) => setQuantity(cards, row.id, next));
  }

  function onQty(card: DeckCard, delta: number) {
    if (isToken(card)) applyQuantity(card, card.quantity + delta);
    else applyQuantity(card, (live(card)?.quantity ?? 0) + delta);
  }

  function onRemove(card: DeckCard) {
    const row = live(card);
    if (!isOwner || !row) return;
    snapshot("Removed card");
    session?.edit((cards) => setQuantity(cards, row.id, 0));
  }

  function moveCardToBoard(card: DeckCard, board: DeckBoard) {
    const row = live(card);
    if (!isOwner || !row || row.board === board) return;
    snapshot("Moved card");
    session?.edit((cards) => moveToBoard(cards, row.id, board));
  }

  return { applyQuantity, onQty, onRemove, moveCardToBoard };
}
