import type { MouseEvent, ReactNode } from "react";
import { useEffect, useState } from "react";
import { boardDropId, groupDropId, listColDropId, listColNewDropId } from "../lib/deck/cardDrop";
import { DRAG_EVENT } from "./CardDragLayer";
import { ColumnGrip } from "./ColumnGrip";
import { RateLimitedImg } from "./RateLimitedImg";
import { StackCards, useStackHoverIndex } from "./StackCards";
import { useLinkPicking } from "../hooks/useDeckLinks";
import type { DeckBoard, DeckCard } from "../types/deck";
import type { ListColumnLayout } from "../lib/deckPreferences";
import { useCardSize } from "./CardSizeSlider";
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
  stackImageSrc: (c: DeckCard) => string | undefined;
  looksMultiFace: (c: DeckCard) => boolean;
  onImageCardTap: (c: DeckCard, el: HTMLElement) => void;
  onBoard?: (c: DeckCard, board: DeckBoard) => void;
  onRemove?: (c: DeckCard) => void;
  onOpenScroll: (c: DeckCard) => void;
  onCardContext: (e: { preventDefault: () => void; clientX: number; clientY: number }, c: DeckCard) => void;
  onQty: (c: DeckCard, d: number) => void;
  toggleStackFace: (c: DeckCard, e: MouseEvent) => void;
  /** Cards and columns can be dragged. */
  drag: boolean;
  /** Cards picked to act on together, or null when nobody is picking. */
  picked: ReadonlySet<string> | null;
  onMoveColumn: (board: DeckBoard, from: string, to: string) => void;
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
  panel, isOwner, commandGroup, commanderHelp, isMobile, groupMode, addTargetBoard, freshKey, newKeys, displaySections, listLayouts, deckId,
  issuesByOracle, stackImageSrc, looksMultiFace,
  onImageCardTap, onOpenScroll, onCardContext, onQty, onBoard, onRemove, toggleStackFace,
  drag, picked, onMoveColumn, faceView, onRenameColumn, onAddColumn, onRemoveColumn,
}: Props) {
  const cardSize = useCardSize("deck");
  const { onPick, mark } = useLinkPicking();
  /** At this width stacks go one under the other, over the full width. */
  const stacked = useIsMobile(900);
  const [peekCard, setPeekCard] = useState<DeckCard | null>(null);
  useEffect(() => {
    function clearPeek() {
      setPeekCard(null);
    }
    window.addEventListener("deckapp:unreveal", clearPeek);
    window.addEventListener(DRAG_EVENT, clearPeek);
    return () => {
      window.removeEventListener("deckapp:unreveal", clearPeek);
      window.removeEventListener(DRAG_EVENT, clearPeek);
    };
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
      <PictureCard
        key={c.id}
        id={drag ? c.id : undefined}
        name={c.name}
        picked={picked?.has(c.id)}
        stackIndex={variant === "stack" ? index : undefined}
        className={`${frame}${illegal ? ` ${styles.stackIllegal}` : ""}${freshKey === `${c.oracle_id.toLowerCase()}:${c.board}` ? ` ${styles.cardFresh}` : ""}${newKeys?.has(`${c.oracle_id.toLowerCase()}:${c.board}`) ? ` ${styles.cardNew}` : ""}`}
        onClick={() => {
          if (onPick) onPick(c);
          else if (isMobile && variant === "stack") setPeekCard((cur) => (cur?.id === c.id ? null : c));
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
            data-no-drag=""
            onClick={(e) => { e.stopPropagation(); toggleStackFace(c, e); }}
          >
            {faceView[c.id] === "back" ? "Front" : "Back"}
          </button>
        )}
      </PictureCard>
    );
  }

  type Stack = {
    key: string;
    label: string;
    cards: DeckCard[];
    dropId: string;
    empty?: ReactNode;
    /** Its place among the columns of a board that can be moved around. */
    among?: { board: DeckBoard; keys: string[]; at: number };
  };

  /** Marks a column as one that can be moved, and gives its heading the dots. */
  function columnMarks(name: string, among: Stack["among"]) {
    if (!drag || !among) return { marks: {}, handle: undefined, grip: null };
    const { board, keys, at } = among;
    return {
      marks: { "data-col": keys[at], "data-cols": board, "data-col-at": at, "data-col-name": name },
      handle: keys.length > 1 ? "" : undefined,
      grip: <ColumnGrip name={name} keys={keys} at={at} onMove={(from, to) => onMoveColumn(board, from, to)} />,
    };
  }

  function stackNode(col: Stack) {
    const { marks, handle, grip } = columnMarks(col.label, col.among);
    return (
      <div
        key={col.key}
        className={`${styles.stackColumn}${col.key === "commander" ? ` ${styles.commandGroup}` : ""}`}
        data-drop={drag ? col.dropId : undefined}
        {...marks}
      >
        {col.label ? (
        <header className={styles.stackHeader} data-col-handle={handle}>
          {grip}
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
      </div>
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
            const keys = cols.map((col) => col.id);
            body = (
              <div className={styles.stacksRow}>
                {first && stackNode(first)}
                {cols.map((col, i) => {
                  const cards = cardsInColumn(board.cards, layout, col.id, i === 0);
                  const { marks, handle, grip } = columnMarks(col.name || "Cards", { board: board.id, keys, at: i });
                  return (
                    <div
                      key={col.id}
                      className={styles.stackColumn}
                      data-drop={drag ? listColDropId(board.id, col.id) : undefined}
                      {...marks}
                    >
                      <header className={styles.stackHeader} data-col-handle={handle}>
                        {grip}
                        {isOwner ? (
                          <input
                            className={styles.columnNameInput}
                            value={col.name}
                            aria-label="Column name"
                            onChange={(e) => onRenameColumn?.(board.id, col.id, e.target.value)}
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
                    </div>
                  );
                })}
                {isOwner ? (
                  <div
                    className={`${styles.newColumnDrop} ${styles.newColumnDropVisible}`}
                    data-drop={drag ? listColNewDropId(board.id) : undefined}
                  >
                    <button
                      type="button"
                      className={styles.newColumnDropLabel}
                      onClick={() => onAddColumn?.(board.id)}
                    >
                      + New list
                    </button>
                  </div>
                ) : null}
              </div>
            );
          } else {
            body = renderStacks([
              ...(first ? [first] : []),
              ...(board.cards.length ? board.groups : []).map((g, at, all) => ({
                key: g.key,
                label: g.label,
                cards: g.cards,
                dropId: groupDropId(board.id, g.key),
                among: { board: board.id, keys: all.map((other) => other.key), at },
              })),
            ]);
          }

          return (
            <section
              key={board.id}
              className={styles.imageBoard}
              data-board={board.id}
              data-drop={drag ? boardDropId(board.id) : undefined}
              data-flow={groupMode === "grid" ? "grid" : undefined}
            >
              <header className={styles.stackHeader}>
                <h2 className={styles.stackTitle}>{board.label}</h2>
                <span className={styles.stackCount}>{board.count}</span>
              </header>
              {wide && (
                <div className={`${styles.commandGroup} ${styles.commandGrid}`} data-drop={drag ? wide.dropId : undefined}>
                  <header className={styles.stackHeader}>
                    <h3 className={styles.stackTitle}>{wide.label}</h3>
                    <span className={styles.stackCount}>{command?.count}</span>
                  </header>
                  {wide.cards.length
                    ? <div className={styles.imageGrid}>{wide.cards.map((c) => renderCard(c, undefined, "grid"))}</div>
                    : wide.empty}
                </div>
              )}
              {body}
            </section>
          );
        })}
            {isOwner && parked.length > 0 && (
              <div className={styles.emptyBoardRow}>
                {parked.map((board) => (
                  <div key={board.id} data-board={board.id} className={styles.emptyBoardChip} data-drop={drag ? boardDropId(board.id) : undefined}>
                    {board.label}
                  </div>
                ))}
              </div>
            )}
            </>
          );
        })()}
      </div>
  );
}

/** One card picture, in a stack or a grid. */
function PictureCard({ id, name, picked, stackIndex, className, children, onClick, onContextMenu }: {
  /** Set when it can be dragged. */
  id: string | undefined;
  name: string;
  /** Undefined when nobody is picking cards. */
  picked: boolean | undefined;
  /** Its place in a stack, from the back. */
  stackIndex: number | undefined;
  className: string;
  children: ReactNode;
  onClick: () => void;
  onContextMenu: (e: MouseEvent) => void;
}) {
  const shown = useStackHoverIndex();
  // The cards in front of the shown one move down by a whole card.
  const down = shown != null && stackIndex != null && stackIndex > shown;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-pressed={picked}
      data-drag-card={id}
      data-picked={picked}
      data-stack-idx={stackIndex}
      data-haptic=""
      className={`${className}${shown != null && shown === stackIndex ? ` ${styles.stackCardRevealed}` : ""}`}
      style={down ? { transform: "translateY(var(--stack-reveal))" } : undefined}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        e.currentTarget.click();
      }}
    >
      {children}
    </div>
  );
}

const PEEK_BOARDS: { id: DeckBoard; label: string }[] = [
  { id: "commander", label: "Command" },
  { id: "main", label: "Main" },
  { id: "side", label: "Side" },
  { id: "maybe", label: "Maybe" },
];
