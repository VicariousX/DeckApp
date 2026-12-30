import type { MouseEvent, ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  ImageDndProvider,
  DroppableRegion,
  DraggableStackCard,
  boardDropId,
  groupDropId,
  listColDropId,
  listColNewDropId,
  type MobileDropZone,
  type DropTarget,
} from "./ImageDeckDnd";
import { RateLimitedImg } from "./RateLimitedImg";
import { StackCards } from "./StackCards";
import { useCardLinks } from "../hooks/useDeckLinks";
import type { DeckBoard, DeckCard } from "../types/deck";
import type { ListColumnLayout } from "../lib/deckPreferences";
import { useCardSize } from "./CardSizeSlider";
import { CommandDrop } from "./CommandZone";
import { StackColumns } from "./GroupColumns";
import { useIsMobile } from "../hooks/useIsMobile";
import styles from "../pages/DeckBuilderPage.module.css";
import { getListColumnLayout } from "../lib/deckPreferences";

type DisplaySection = {
  id: DeckBoard;
  label: string;
  count: number;
  cards: DeckCard[];
  groups: { key: string; label: string; cards: DeckCard[] }[];
};

type Props = {
  panel: "deck" | "tokens";
  isOwner: boolean;
  /** The commander is the first group. Otherwise it has its own place on the page. */
  commandGroup: boolean;
  /** That other place, so a dragged card can land there. */
  commandZone: HTMLElement | null;
  /** Shown to the owner while there is no commander. */
  commanderHelp: ReactNode;
  isMobile: boolean;
  groupMode: string;
  addTargetBoard?: DeckBoard;
  freshKey?: string | null;
  /** Cards that came in from other pages, marked during this visit. */
  newKeys?: ReadonlySet<string>;
  displaySections: DisplaySection[];
  listLayouts: Partial<Record<DeckBoard, ListColumnLayout>>;
  deckId: string;
  issuesByOracle: Map<string, unknown[]>;
  mobileDropZones: MobileDropZone[];
  desktopDropZones: MobileDropZone[];
  tokenCards: DeckCard[];
  stackImageSrc: (c: DeckCard) => string | undefined;
  looksMultiFace: (c: DeckCard) => boolean;
  onImageCardTap: (c: DeckCard, el: HTMLElement) => void;
  onBoard?: (c: DeckCard, board: DeckBoard) => void;
  onRemove?: (c: DeckCard) => void;
  onOpenScroll: (c: DeckCard) => void;
  onCardContext: (e: { preventDefault: () => void; clientX: number; clientY: number }, c: DeckCard) => void;
  onQty: (c: DeckCard, d: number) => void;
  toggleStackFace: (c: DeckCard, e: MouseEvent) => void;
  handleImageDrop: (sourceCardId: string, target: DropTarget) => void;
  faceView: Record<string, "front" | "back">;
  onRenameColumn?: (board: DeckBoard, colId: string, name: string) => void;
  onAddColumn?: (board: DeckBoard) => void;
  onRemoveColumn?: (board: DeckBoard, colId: string) => void;
};

function cardsInColumn(
  cards: DeckCard[],
  layout: ListColumnLayout,
  colId: string,
  isFirst: boolean
) {
  const ids = new Set(layout.columns.map((c) => c.id));
  return cards.filter((c) => {
    const placed = layout.placement[c.id];
    if (placed && ids.has(placed)) return placed === colId;
    return isFirst;
  });
}

export function DeckImageView({
  panel, isOwner, commandGroup, commandZone, commanderHelp, isMobile, groupMode, addTargetBoard, freshKey, newKeys, displaySections, listLayouts, deckId,
  issuesByOracle, mobileDropZones, desktopDropZones, tokenCards, stackImageSrc, looksMultiFace,
  onImageCardTap, onOpenScroll, onCardContext, onQty, onBoard, onRemove, toggleStackFace,
  handleImageDrop, faceView, onRenameColumn, onAddColumn, onRemoveColumn,
}: Props) {
  const cardSize = useCardSize("deck");
  const { links, mark } = useCardLinks();
  /** At this width stacks go one under the other, over the full width. */
  const stacked = useIsMobile(900);
  const [peekCard, setPeekCard] = useState<DeckCard | null>(null);
  useEffect(() => {
    function clearPeek() {
      setPeekCard(null);
    }
    window.addEventListener("deckapp:unreveal", clearPeek);
    return () => window.removeEventListener("deckapp:unreveal", clearPeek);
  }, []);
  useEffect(() => {
    if (!peekCard) return;
    function onAway(e: PointerEvent) {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest("[data-stack-idx], [data-peek-ui], [role=dialog]")) return;
      setPeekCard(null);
    }
    document.addEventListener("pointerdown", onAway);
    return () => document.removeEventListener("pointerdown", onAway);
  }, [peekCard]);
  const livePeek =
    displaySections.flatMap((section) => section.cards).find((card) => card.id === peekCard?.id) ??
    null;

  function stackOf(cards: DeckCard[], cardsNode: ReactNode) {
    const peekIndex =
      isMobile && livePeek ? cards.findIndex((card) => card.id === livePeek.id) : -1;
    return (
      <div className={styles.stackFrame}>
        <StackCards
          count={cards.length}
          revealIndex={isMobile ? (peekIndex >= 0 ? peekIndex : null) : undefined}
        >
          {cardsNode}
        </StackCards>
        {peekIndex >= 0 && livePeek ? (
          <div
            className={styles.peekSides}
            data-peek-ui=""
            style={{ top: `calc(${peekIndex} * var(--stack-peek))` }}
          >
            <div className={styles.peekLeft}>
              <span className={styles.peekInset} />
              {PEEK_BOARDS.map((board) => (
                <button
                  key={board.id}
                  type="button"
                  aria-pressed={livePeek.board === board.id}
                  className={`btn-choice${livePeek.board === board.id ? ` ${styles.peekOn}` : ""}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onBoard?.(livePeek, board.id)}
                >
                  {board.label}
                </button>
              ))}
              {isOwner && onRemove ? (
                <button
                  type="button"
                  className={styles.peekRemove}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onRemove(livePeek)}
                >
                  Remove
                </button>
              ) : null}
              <span className={styles.peekInset} />
            </div>
            <div className={styles.peekGap} />
            <div className={styles.peekRight}>
              <span className={styles.peekInset} />
              {isOwner ? (
                <div className={styles.peekQty}>
                  <button type="button" className="btn-icon" aria-label="Decrease quantity" onPointerDown={(e) => e.stopPropagation()} onClick={() => onQty(livePeek, -1)}>−</button>
                  <span>×{livePeek.quantity}</span>
                  <button type="button" className="btn-icon" aria-label="Increase quantity" onPointerDown={(e) => e.stopPropagation()} onClick={() => onQty(livePeek, 1)}>+</button>
                </div>
              ) : (
                <span className={styles.peekQty}>×{livePeek.quantity}</span>
              )}
              <button
                type="button"
                className={styles.peekOpen}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  const card = livePeek;
                  setPeekCard(null);
                  onOpenScroll(card);
                }}
              >
                Open
              </button>
              <span className={styles.peekInset} />
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  function renderCard(c: DeckCard, index: number | undefined, variant: "stack" | "grid") {
    const src = stackImageSrc(c);
    const illegal = issuesByOracle.has(c.oracle_id.toLowerCase());
    const frame =
      variant === "grid" ? styles.gridCard :
      styles.stackCard;
    const imgClass =
      variant === "grid" ? styles.gridCardImg :
      styles.stackCardImg;
    return (
      <DraggableStackCard
        key={c.id}
        card={c}
        stackIndex={variant === "stack" ? index : undefined}
        disabled={!isOwner}
        className={`${frame}${illegal ? ` ${styles.stackIllegal}` : ""}${freshKey === `${c.oracle_id.toLowerCase()}:${c.board}` ? ` ${styles.cardFresh}` : ""}${newKeys?.has(`${c.oracle_id.toLowerCase()}:${c.board}`) ? ` ${styles.cardNew}` : ""}`}
        onPointerUp={() => {
          if (!isMobile || variant !== "stack") return;
          if (links?.picking) {
            links.onPick(c);
            return;
          }
          setPeekCard((cur) => (cur?.id === c.id ? null : c));
        }}
        onClick={(e) => {
          if (isMobile && variant === "stack") {
            e.stopPropagation();
            return;
          }
          if (links?.picking) links.onPick(c);
          else onOpenScroll(c);
        }}
        onContextMenu={(e) => {
          if (isMobile) { e.preventDefault(); return; }
          onCardContext(e, c);
        }}
      >
        <div className={styles.stackCardLink} data-link={mark(c)} data-deck-card={`${c.oracle_id.toLowerCase()}:${c.board}`} title={c.name}>
          {src ? (
            <RateLimitedImg
              src={src}
              alt={c.name}
              className={imgClass}
              loading="lazy"
              draggable={false}
            />
          ) : (
            <div className={variant === "stack" ? styles.stackCardPlaceholder : imgClass}>{c.name}</div>
          )}
        </div>
        {c.quantity > 1 && <span className={styles.stackQty}>×{c.quantity}</span>}
        {looksMultiFace(c) && (
          <button
            type="button"
            className={styles.stackFlipBtn}
            onClick={(e) => { e.stopPropagation(); toggleStackFace(c, e); }}
          >
            {faceView[c.id] === "back" ? "Front" : "Back"}
          </button>
        )}
      </DraggableStackCard>
    );
  }

  type Stack = { key: string; label: string; cards: DeckCard[]; dropId: string; empty?: ReactNode };

  function stackNode(col: Stack) {
    return (
      <DroppableRegion
        key={col.key}
        id={col.dropId}
        className={`${styles.stackColumn}${col.key === "commander" ? ` ${styles.commandGroup}` : ""}`}
        activeClassName={styles.stackColumnDropActive}
        disabled={!isOwner}
      >
        {col.label ? (
        <header className={styles.stackHeader}>
          <h3 className={styles.stackTitle}>{col.label}</h3>
          <span className={styles.stackCount}>
            {col.cards.reduce((n, c) => n + c.quantity, 0)}
          </span>
        </header>
        ) : null}
        {col.cards.length === 0 ? (
          col.empty ?? <p className={styles.boardZoneEmpty}>Empty</p>
        ) : (
          <>
          {stackOf(col.cards, col.cards.map((c, i) => renderCard(c, i, "stack")))}
          </>
        )}
      </DroppableRegion>
    );
  }

  function renderStacks(columns: Stack[]) {
    if (stacked) return <div className={styles.stacksRow}>{columns.map(stackNode)}</div>;
    return (
      <StackColumns
        cardSize={cardSize}
        items={columns.map((col) => ({ key: col.key, rows: col.cards.length, node: stackNode(col) }))}
      />
    );
  }

  return (
    <ImageDndProvider
      enabled={isOwner && panel === "deck"}
      isMobile={isMobile}
      mobileZones={mobileDropZones}
      desktopZones={desktopDropZones}
      onDropCard={handleImageDrop}
      renderOverlay={(cardId) => {
        const c =
          displaySections.flatMap((s) => s.cards).find((x) => x.id === cardId) ??
          tokenCards.find((x) => x.id === cardId);
        if (!c) return null;
        if (isMobile) {
          return (
            <div className={styles.dndOrb} aria-hidden>
              <span>{c.name.slice(0, 1)}</span>
            </div>
          );
        }
        const src = stackImageSrc(c);
        return src ? (
          <RateLimitedImg src={src} alt={c.name} className={styles.dndOverlayImg} draggable={false} />
        ) : (
          <div className={styles.stackCardPlaceholder}>{c.name}</div>
        );
      }}
    >
      <div className={styles.imageBoardLayout} style={{ ["--deck-card" as string]: `${cardSize}px` }}>
        {(() => {
          const command = commandGroup ? displaySections.find((board) => board.id === "commander") : undefined;
          const commandStack: Stack | null = command
            ? {
                key: "commander",
                label: command.count > 1 ? "Commanders" : "Commander",
                cards: command.cards,
                dropId: boardDropId("commander"),
                empty: isOwner ? commanderHelp : <p className={styles.boardZoneEmpty}>No commander.</p>,
              }
            : null;
          const boards = displaySections.filter((board) => board.id !== "commander");
          const parked = boards.filter((board) => {
            if (panel !== "deck") return false;
            if (board.cards.length > 0) return false;
            if (board.id === "main") return false;
            return board.id !== addTargetBoard;
          });
          const visible = boards.filter((board) => !parked.some((item) => item.id === board.id));
          return (
            <>
            {panel === "deck" && <CommandDrop zone={isOwner ? commandZone : null} />}
            {visible.map((board) => {
          const layout = listLayouts[board.id] ?? getListColumnLayout(deckId, board.id);

          let body: ReactNode;
          const commandHere = board.id === "main" ? commandStack : null;
          // Pictures in a plain grid, and the help for an empty place, need the full width.
          const wide = commandHere && (groupMode === "grid" || !commandHere.cards.length) ? commandHere : null;
          const first = wide ? null : commandHere;
          if (board.cards.length === 0 && groupMode !== "none" && !first) {
            body = <p className={styles.boardZoneEmpty}>No cards on this board.</p>;
          } else if (groupMode === "grid") {
            body = (
              <div className={styles.imageGrid}>
                {board.cards.map((c) => renderCard(c, undefined, "grid"))}
              </div>
            );
          } else if (groupMode === "none") {
            const cols = layout.columns;
            body = (
              <div className={styles.stacksRow}>
                {first && stackNode(first)}
                {cols.map((col, i) => {
                  const cards = cardsInColumn(board.cards, layout, col.id, i === 0);
                  return (
                    <DroppableRegion
                      key={col.id}
                      id={listColDropId(board.id, col.id)}
                      className={styles.stackColumn}
                      activeClassName={styles.stackColumnDropActive}
                      disabled={!isOwner}
                    >
                      <header className={styles.stackHeader}>
                        {isOwner ? (
                          <input
                            className={styles.columnNameInput}
                            value={col.name}
                            aria-label="Column name"
                            onChange={(e) => onRenameColumn?.(board.id, col.id, e.target.value)}
                            onPointerDown={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <h3 className={styles.stackTitle}>{col.name}</h3>
                        )}
                        <span className={styles.stackCount}>
                          {cards.reduce((n, c) => n + c.quantity, 0)}
                        </span>
                        {isOwner && cols.length > 1 ? (
                          <button
                            type="button"
                            className={styles.removeColumnBtn}
                            aria-label={`Remove ${col.name}`}
                            onClick={() => onRemoveColumn?.(board.id, col.id)}
                          >
                            ×
                          </button>
                        ) : null}
                      </header>
                      {cards.length === 0 ? (
                        <p className={styles.boardZoneEmpty}>{isOwner ? "Drop cards here" : "Empty"}</p>
                      ) : (
                        <>
                        {stackOf(cards, cards.map((c, idx) => renderCard(c, idx, "stack")))}
                        </>
                      )}
                    </DroppableRegion>
                  );
                })}
                {isOwner ? (
                  <DroppableRegion
                    id={listColNewDropId(board.id)}
                    className={`${styles.newColumnDrop} ${styles.newColumnDropVisible}`}
                    activeClassName={styles.newColumnDropActive}
                  >
                    <button
                      type="button"
                      className={styles.newColumnDropLabel}
                      onClick={() => onAddColumn?.(board.id)}
                    >
                      + Column
                    </button>
                  </DroppableRegion>
                ) : null}
              </div>
            );
          } else {
            body = renderStacks([
              ...(first ? [first] : []),
              ...(board.cards.length ? board.groups : []).map((g) => ({
                key: g.key,
                label: g.label,
                cards: g.cards,
                dropId: groupDropId(board.id, g.key),
              })),
            ]);
          }

          return (
            <DroppableRegion
              key={board.id}
              id={boardDropId(board.id)}
              dataBoard={board.id}
              className={styles.imageBoard}
              activeClassName={styles.stackColumnDropActive}
              disabled={!isOwner}
            >
              <header className={styles.stackHeader}>
                <h2 className={styles.stackTitle}>{board.label}</h2>
                <span className={styles.stackCount}>{board.count}</span>
              </header>
              {wide && (
                <DroppableRegion
                  id={wide.dropId}
                  className={`${styles.commandGroup} ${styles.commandGrid}`}
                  activeClassName={styles.stackColumnDropActive}
                  disabled={!isOwner}
                >
                  <header className={styles.stackHeader}>
                    <h3 className={styles.stackTitle}>{wide.label}</h3>
                    <span className={styles.stackCount}>{command?.count}</span>
                  </header>
                  {wide.cards.length
                    ? <div className={styles.imageGrid}>{wide.cards.map((c) => renderCard(c, undefined, "grid"))}</div>
                    : wide.empty}
                </DroppableRegion>
              )}
              {body}
            </DroppableRegion>
          );
        })}
            {isOwner && parked.length > 0 && (
              <div className={styles.emptyBoardRow}>
                {parked.map((board) => (
                  <DroppableRegion
                    key={board.id}
                    id={boardDropId(board.id)}
                    dataBoard={board.id}
                    className={styles.emptyBoardChip}
                    activeClassName={styles.stackColumnDropActive}
                    disabled={!isOwner}
                  >
                    {board.label}
                  </DroppableRegion>
                ))}
              </div>
            )}
            </>
          );
        })()}
      </div>
    </ImageDndProvider>
  );
}

const PEEK_BOARDS: { id: DeckBoard; label: string }[] = [
  { id: "commander", label: "Command" },
  { id: "main", label: "Main" },
  { id: "side", label: "Side" },
  { id: "maybe", label: "Maybe" },
];
