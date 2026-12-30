import { CardContextMenu } from "./CardContextMenu";
import { CardEnlargeOverlay } from "./CardImage";
import type { DeckCard, DeckBoard } from "../types/deck";
import type { DeckToken } from "../lib/deck/deckTokens";
import type { ListColumnLayout } from "../lib/deckPreferences";
import { getListColumnLayout } from "../lib/deckPreferences";
import styles from "../pages/DeckBuilderPage.module.css";

type Board = { id: DeckBoard; label: string };

type Props = {
  imageActionId: string | null;
  imageActionPos: { x: number; y: number };
  isMobile: boolean;
  viewMode: string;
  detail: { cards: DeckCard[]; deck: { id: string } } | null;
  tokenCards: DeckCard[];
  ctxMenu: { x: number; y: number; card: DeckCard } | null;
  enhanceCard: DeckCard | null;
  isOwner: boolean;
  panel: string;
  groupMode: string;
  listLayouts: Partial<Record<DeckBoard, ListColumnLayout>>;
  boards: Board[];
  deckTokens: DeckToken[];
  stackImageSrc: (c: DeckCard) => string | undefined;
  onCloseMenu: () => void;
  onOpenMenu: (x: number, y: number, card: DeckCard) => void;
  onEnhance: (c: DeckCard) => void;
  onCloseEnhance: () => void;
  onOpenModal: (c: DeckCard, jump?: string) => void;
  /** Puts the card in a link: the one being made, or a new one. */
  onLink?: (c: DeckCard) => void;
  /** The links it is already in, by oracle id, and where to see them. */
  links?: { counts: ReadonlyMap<string, number>; onShow: (c: DeckCard) => void };
  onQty: (c: DeckCard, d: number) => void;
  onRemove: (c: DeckCard) => void;
  onApplyQuantity: (c: DeckCard, q: number) => void;
  moveCardToBoard: (c: DeckCard, board: DeckBoard) => void;
  placeCardInListColumn: (board: DeckBoard, cardId: string, colId: string) => void;
};

export function DeckCardActions({
  imageActionId, imageActionPos, isMobile, viewMode, detail, tokenCards,
  ctxMenu, enhanceCard, isOwner, panel, groupMode, listLayouts, boards,
  deckTokens, stackImageSrc, onCloseMenu, onOpenMenu, onEnhance, onCloseEnhance,
  onOpenModal, onLink, links, onQty, onRemove, onApplyQuantity, moveCardToBoard, placeCardInListColumn,
}: Props) {
  const liveCard = (id: string) =>
    detail?.cards.find((c) => c.id === id) ?? tokenCards.find((c) => c.id === id);

  return (
    <>
      {imageActionId && isMobile && viewMode === "image" && (() => {
        const card = liveCard(imageActionId);
        if (!card) return null;
        return (
          <button
            type="button"
            className={`btn-icon ${styles.imageMoreBtn}`}
            data-image-more=""
            style={{ left: imageActionPos.x, top: imageActionPos.y }}
            aria-label={`Options for ${card.name}`}
            onClick={() => onOpenMenu(imageActionPos.x, imageActionPos.y + 40, card)}
          >
            ⋮
          </button>
        );
      })()}
      {ctxMenu && (
        <CardContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          target={{
            scryfallId: ctxMenu.card.scryfall_id,
            oracleId: ctxMenu.card.oracle_id,
            name: ctxMenu.card.name,
            typeLine: ctxMenu.card.type_line,
            imageUrl: stackImageSrc(ctxMenu.card),
          }}
          quantity={(liveCard(ctxMenu.card.id) ?? ctxMenu.card).quantity}
          onClose={onCloseMenu}
          board={
            isOwner && panel === "deck"
              ? {
                  boards,
                  value: (liveCard(ctxMenu.card.id) ?? ctxMenu.card).board,
                  onChange: (board) => moveCardToBoard(ctxMenu.card, board),
                }
              : undefined
          }
          moveTargets={
            isOwner && groupMode === "none" && detail
              ? boards.flatMap((b) => {
                  const layout = listLayouts[b.id] ?? getListColumnLayout(detail.deck.id, b.id);
                  return layout.columns.map((col) => ({
                    label: `${b.label}: ${col.name}`,
                    onSelect: () => {
                      if (ctxMenu.card.board !== b.id) moveCardToBoard(ctxMenu.card, b.id);
                      placeCardInListColumn(b.id, ctxMenu.card.id, col.id);
                    },
                  }));
                })
              : undefined
          }
          onEnhance={() => onEnhance(ctxMenu.card)}
          onOpenModal={(jump) => onOpenModal(ctxMenu.card, jump)}
          onLink={onLink ? () => onLink(ctxMenu.card) : undefined}
          links={links && { count: links.counts.get(ctxMenu.card.oracle_id.toLowerCase()) ?? 0, onShow: () => links.onShow(ctxMenu.card) }}
          onQty={isOwner ? (d) => void onQty(liveCard(ctxMenu.card.id) ?? ctxMenu.card, d) : undefined}
          onRemove={
            isOwner
              ? () => {
                  const live = liveCard(ctxMenu.card.id) ?? ctxMenu.card;
                  if (panel === "tokens" || deckTokens.some((t) => t.id === live.id)) {
                    void onApplyQuantity(live, 0);
                  } else {
                    void onRemove(live);
                  }
                }
              : undefined
          }
        />
      )}
      {enhanceCard && (
        <CardEnlargeOverlay
          frontSrc={stackImageSrc(enhanceCard) || ""}
          frontName={enhanceCard.name}
          onClose={onCloseEnhance}
          onActivate={() => { onOpenModal(enhanceCard); onCloseEnhance(); }}
          hint="Click the card for details · click outside to close"
        />
      )}
    </>
  );
}
