import type { Dispatch, SetStateAction } from "react";
import { removeCardFromDeck, setCardBoard, setCardQuantity } from "../services/deckService";
import { sortCards } from "../lib/deck/boardHelpers";
import type { DeckBoard, DeckCard, DeckDetail } from "../types/deck";
import type { DeckToken } from "../lib/deck/deckTokens";

type Deps = {
  isOwner: boolean;
  panel: string;
  deckTokens: DeckToken[];
  setDeckTokens: Dispatch<SetStateAction<DeckToken[]>>;
  deckId: string | undefined;
  saveDeckTokens: (id: string, list: DeckToken[]) => void;
  patchCard: (cardId: string, patch: Partial<DeckCard> | null) => void;
  setError: (msg: string | null) => void;
  loadDeck: (opts?: { silent?: boolean }) => void | Promise<void>;
  snapshot: (label: string) => void;
  setDetail: Dispatch<SetStateAction<DeckDetail | null>>;
  /** Quantity change for a card that has not been saved yet. */
  onPendingSync?: (card: DeckCard, next: number) => void;
  /** Move a card that has not been saved yet onto another board. */
  onPendingMove?: (card: DeckCard, board: DeckBoard) => void;
};

function moveLocal(prev: DeckDetail | null, card: DeckCard, board: DeckBoard): DeckDetail | null {
  if (!prev) return prev;
  const without = prev.cards.filter((row) => row.id !== card.id);
  const dest = without.find(
    (row) => row.oracle_id.toLowerCase() === card.oracle_id.toLowerCase() && row.board === board
  );
  if (dest) {
    return {
      ...prev,
      cards: without.map((row) =>
        row.id === dest.id ? { ...row, quantity: row.quantity + card.quantity } : row
      ),
    };
  }
  return { ...prev, cards: [...without, { ...card, board }] };
}

function undoMove(prev: DeckDetail | null, source: DeckCard, board: DeckBoard): DeckDetail | null {
  if (!prev) return prev;
  const relocated = prev.cards.find((row) => row.id === source.id && row.board === board);
  if (relocated) {
    return { ...prev, cards: prev.cards.map((row) => (row.id === source.id ? source : row)) };
  }
  const oracle = source.oracle_id.toLowerCase();
  return {
    ...prev,
    cards: [
      ...prev.cards.flatMap((row) => {
        if (row.oracle_id.toLowerCase() !== oracle || row.board !== board) return [row];
        const next = row.quantity - source.quantity;
        return next > 0 ? [{ ...row, quantity: next }] : [];
      }),
      source,
    ],
  };
}

export function useDeckCardActions(deps: Deps) {
  const {
    isOwner,
    panel,
    deckTokens,
    setDeckTokens,
    deckId,
    saveDeckTokens,
    patchCard,
    setError,
    loadDeck,
    snapshot,
    setDetail,
    onPendingSync,
    onPendingMove,
  } = deps;

  async function applyQuantity(card: DeckCard, next: number) {
    if (!isOwner) return;
    if (panel === "tokens" || deckTokens.some((t) => t.id === card.id)) {
      setDeckTokens((prev) => {
        const nextList =
          next <= 0
            ? prev.filter((t) => t.id !== card.id)
            : prev.map((t) => (t.id === card.id ? { ...t, quantity: next } : t));
        if (deckId) saveDeckTokens(deckId, nextList);
        return nextList;
      });
      return;
    }
    const prevQty = card.quantity;
    if (card.id.startsWith("pending:")) {
      if (next <= 0) patchCard(card.id, null);
      else patchCard(card.id, { quantity: next });
      onPendingSync?.(card, next);
      return;
    }
    if (next <= 0) {
      patchCard(card.id, null);
      const { error: err } = await removeCardFromDeck(card.id);
      if (err) {
        setError(err);
        patchCard(card.id, { quantity: prevQty });
        void loadDeck({ silent: true });
      }
      return;
    }
    patchCard(card.id, { quantity: next });
    const { error: err } = await setCardQuantity(card.id, next);
    if (err) {
      setError(err);
      patchCard(card.id, { quantity: prevQty });
    }
  }

  async function onQty(card: DeckCard, delta: number) {
    await applyQuantity(card, card.quantity + delta);
  }

  async function onQtyCommit(card: DeckCard, raw: string) {
    const n = parseInt(raw, 10);
    if (Number.isNaN(n)) return;
    await applyQuantity(card, n);
  }

  async function onRemove(card: DeckCard) {
    if (!isOwner) return;
    snapshot("Removed card");
    const removed = card;
    patchCard(card.id, null);
    const { error: err } = await removeCardFromDeck(card.id);
    if (err) {
      setError(err);
      setDetail((prev) =>
        prev ? { ...prev, cards: sortCards([...prev.cards, removed]) } : prev
      );
    }
  }

  async function moveCardToBoard(card: DeckCard, board: DeckBoard) {
    if (!isOwner || card.board === board) return;
    snapshot("Moved card");
    const source = card;
    setDetail((prev) => moveLocal(prev, source, board));
    if (card.id.startsWith("pending:") || card.id.startsWith("lookup:")) {
      onPendingMove?.(card, board);
      return;
    }
    const { card: saved, removedId, error: err } = await setCardBoard(card, board);
    if (err || !saved) {
      setError(err ?? "Could not move card.");
      setDetail((prev) => undoMove(prev, source, board));
      return;
    }
    setDetail((prev) => {
      if (!prev) return prev;
      let cards = prev.cards.filter((c) => c.id !== source.id && c.id !== removedId && c.id !== saved.id);
      const exists = cards.find(
        (c) => c.oracle_id.toLowerCase() === saved.oracle_id.toLowerCase() && c.board === saved.board
      );
      if (exists) {
        cards = cards.map((c) =>
          c.id === exists.id
            ? { ...c, ...saved, id: saved.id, quantity: Math.max(c.quantity, saved.quantity), tag_ids: c.tag_ids ?? saved.tag_ids }
            : c
        );
      } else {
        cards = [...cards, { ...saved, tag_ids: source.tag_ids ?? saved.tag_ids ?? [] }];
      }
      return { ...prev, cards: sortCards(cards) };
    });
  }

  return { applyQuantity, onQty, onQtyCommit, onRemove, moveCardToBoard };
}
