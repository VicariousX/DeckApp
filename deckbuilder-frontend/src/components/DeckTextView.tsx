import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CommandDrop } from "./CommandZone";
import { GroupColumns } from "./GroupColumns";
import { ManaCost } from "./ManaCost";
import { LinkIcon } from "./ToolIcons";
import { useCardLinks } from "../hooks/useDeckLinks";
import { renderTextWithSymbols } from "../utils/symbols";
import type { DeckCard, DeckBoard } from "../types/deck";
import { DroppableRegion, boardDropId, cardDragId, listColDropId, listColNewDropId } from "./ImageDeckDnd";
import styles from "../pages/DeckBuilderPage.module.css";

type DisplaySection = {
  id: DeckBoard;
  label: string;
  count: number;
  cards: DeckCard[];
  groups: { key: string; label: string; cards: DeckCard[] }[];
};

type Props = {
  displaySections: DisplaySection[];
  groupMode: "type" | "tag" | "none" | "grid";
  addTargetBoard: DeckBoard;
  freshKey?: string | null;
  /** Cards that came in from other pages, marked during this visit. */
  newKeys?: ReadonlySet<string>;
  isOwner: boolean;
  /** The commander is the first group. Otherwise it has its own place on the page. */
  commandGroup: boolean;
  /** That other place, so a dragged card can land there. */
  commandZone: HTMLElement | null;
  /** Shown to the owner while there is no commander. */
  commanderHelp: ReactNode;
  issuesByOracle: Map<string, unknown[]>;
  expandedId: string | null;
  oracleById: Record<string, string>;
  imageFor: (c: DeckCard) => string | undefined;
  onToggleOracle: (c: DeckCard) => void;
  onCardContext: (e: { preventDefault: () => void; clientX: number; clientY: number }, c: DeckCard) => void;
  onQty: (c: DeckCard, d: number) => void;
  onMore: (c: DeckCard, x: number, y: number) => void;
  dragList?: boolean;
  onRenameColumn?: (board: DeckBoard, colId: string, name: string) => void;
  onAddColumn?: (board: DeckBoard) => void;
  onRemoveColumn?: (board: DeckBoard, colId: string) => void;
};

function cardKey(card: DeckCard) {
  return card.id.startsWith("lookup:") ? card.id : `${card.oracle_id.toLowerCase()}:${card.board}`;
}

export function DeckTextView({
  displaySections, groupMode, addTargetBoard, freshKey, newKeys, isOwner, commandGroup, commandZone, commanderHelp, issuesByOracle,
  expandedId, oracleById, imageFor,
  onToggleOracle, onCardContext, onQty, onMore,
  dragList, onRenameColumn, onAddColumn, onRemoveColumn,
}: Props) {
  const command = commandGroup ? displaySections.find((board) => board.id === "commander") : undefined;
  const boards = displaySections.filter((board) => board.id !== "commander");
  const parked = boards.filter((board) => {
    if (board.cards.length > 0 || board.id === "main") return false;
    return board.id !== addTargetBoard;
  });
  const visible = boards.filter((board) => !parked.some((item) => item.id === board.id));

  const rows = (cards: DeckCard[], drag: boolean) => (
    <ul className={styles.cardList}>
      {cards.map((c) => (
        <TextRow
          key={c.id}
          card={c}
          fresh={freshKey === cardKey(c)}
          isNew={newKeys?.has(cardKey(c))}
          drag={drag}
          illegal={issuesByOracle.has(c.oracle_id.toLowerCase())}
          open={expandedId === c.id}
          oracle={oracleById[c.id]}
          image={imageFor(c)}
          isOwner={isOwner}
          onToggle={() => void onToggleOracle(c)}
          onContext={(e) => onCardContext(e, c)}
          onQty={(d) => void onQty(c, d)}
          onMore={(x, y) => onMore(c, x, y)}
        />
      ))}
    </ul>
  );

  function commandNode(board: DisplaySection) {
    const body = (
      <>
        <h3 className={styles.groupTitle}>
          {board.count > 1 ? "Commanders" : "Commander"}
          <span className={styles.groupCount}>{board.count}</span>
        </h3>
        {board.cards.length > 0
          ? rows(board.cards, Boolean(dragList))
          : isOwner ? commanderHelp : <p className={styles.boardZoneEmpty}>No commander.</p>}
      </>
    );
    const className = `${styles.group} ${styles.commandGroup}${groupMode === "none" ? ` ${styles.listCol}` : ""}`;
    if (!dragList) return <div key="commander" className={className} data-board="commander">{body}</div>;
    return (
      <DroppableRegion
        key="commander"
        id={boardDropId("commander")}
        dataBoard="commander"
        className={className}
        activeClassName={styles.listColDrop}
        disabled={!isOwner}
      >
        {body}
      </DroppableRegion>
    );
  }

  return (
    <div className={styles.textBoardLayout}>
      {dragList && <CommandDrop zone={commandZone} />}
      {visible.map((board) => {
        const columnar = groupMode === "none";
        const commandFirst = command && board.id === "main" ? command : null;
        const groupNode = (g: (typeof board.groups)[number]) => {
          const count = g.cards.reduce((n, c) => n + c.quantity, 0);
          const column = (
            <>
              {columnar ? (
                <header className={styles.listColHead}>
                  {isOwner ? (
                    <input
                      className={styles.listColName}
                      value={g.label || "Cards"}
                      aria-label="Column name"
                      onChange={(e) => onRenameColumn?.(board.id, g.key, e.target.value)}
                    />
                  ) : (
                    <h3 className={styles.listColNameStatic}>{g.label || "Cards"}</h3>
                  )}
                  <span className={styles.groupCount}>{count}</span>
                  {isOwner && board.groups.length > 1 ? (
                    <button
                      type="button"
                      className={styles.listColRemove}
                      aria-label={`Remove ${g.label || "column"}`}
                      onClick={() => onRemoveColumn?.(board.id, g.key)}
                    >
                      ×
                    </button>
                  ) : null}
                </header>
              ) : g.label ? (
                <h3 className={styles.groupTitle}>
                  {g.label}
                  <span className={styles.groupCount}>{count}</span>
                </h3>
              ) : null}
              {g.cards.length === 0 ? (
                <p className={styles.boardZoneEmpty}>{columnar && isOwner ? "Drop cards here" : "Empty"}</p>
              ) : (
                rows(g.cards, Boolean(dragList) && columnar)
              )}
            </>
          );
          if (!columnar || !isOwner) {
            return (
              <div key={`${board.id}-${g.key}`} className={`${styles.group}${columnar ? ` ${styles.listCol}` : ""}`}>
                {column}
              </div>
            );
          }
          return (
            <DroppableRegion
              key={`${board.id}-${g.key}`}
              id={listColDropId(board.id, g.key)}
              className={`${styles.group} ${styles.listCol}`}
              activeClassName={styles.listColDrop}
              disabled={!isOwner}
            >
              {column}
            </DroppableRegion>
          );
        };
        const body = (
          <>
          <header className={styles.stackHeader}>
            <h2 className={styles.stackTitle}>{board.label}</h2>
            <span className={styles.stackCount}>{board.count}</span>
          </header>
          {columnar ? (
            <div className={`${styles.groups} ${styles.groupsColumns}`}>
              {commandFirst && commandNode(commandFirst)}
              {board.groups.map(groupNode)}
              {isOwner ? (
                <DroppableRegion
                  id={listColNewDropId(board.id)}
                  className={styles.listColAddWrap}
                  activeClassName={styles.listColDrop}
                >
                  <button
                    type="button"
                    className={styles.listColAdd}
                    aria-label="Add column"
                    onClick={() => onAddColumn?.(board.id)}
                  >
                    + New list
                  </button>
                </DroppableRegion>
              ) : null}
            </div>
          ) : (
            <>
              <GroupColumns
                items={[
                  ...(commandFirst ? [{ key: "commander", rows: commandFirst.cards.length, node: commandNode(commandFirst) }] : []),
                  ...(board.cards.length ? board.groups : []).map((g) => ({ key: g.key, rows: g.cards.length, node: groupNode(g) })),
                ]}
              />
              {board.cards.length === 0 && (
                <p className={styles.boardZoneEmpty}>
                  {!isOwner
                    ? "No cards on this board."
                    : board.id === "main"
                      ? "Add cards by name at the top of the page."
                      : "Add cards to this board."}
                </p>
              )}
            </>
          )}
          </>
        );
        return (
          <section key={board.id} className={styles.imageBoard} data-board={board.id}>
            {body}
          </section>
        );
      })}
      {isOwner && parked.length > 0 && (
        <div className={styles.emptyBoardRow}>
          {parked.map((board) => (
            <DroppableRegion
              key={board.id}
              id={boardDropId(board.id)}
              className={styles.emptyBoardChip}
              activeClassName={styles.listColDrop}
              disabled={!isOwner}
            >
              {board.label}
            </DroppableRegion>
          ))}
        </div>
      )}
    </div>
  );
}

function TextRow(props: {
  card: DeckCard;
  fresh?: boolean;
  isNew?: boolean;
  drag?: boolean;
  illegal: boolean;
  open: boolean;
  oracle: string | undefined;
  image: string | undefined;
  isOwner: boolean;
  onToggle: () => void;
  onContext: (e: { preventDefault: () => void; clientX: number; clientY: number }) => void;
  onQty: (d: number) => void;
  onMore: (x: number, y: number) => void;
}) {
  if (props.drag) return <DraggableTextRow {...props} />;
  return <TextRowBody {...props} />;
}

function DraggableTextRow(props: {
  card: DeckCard;
  fresh?: boolean;
  isNew?: boolean;
  illegal: boolean;
  open: boolean;
  oracle: string | undefined;
  image: string | undefined;
  isOwner: boolean;
  onToggle: () => void;
  onContext: (e: { preventDefault: () => void; clientX: number; clientY: number }) => void;
  onQty: (d: number) => void;
  onMore: (x: number, y: number) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: cardDragId(props.card.id),
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: cardDragId(props.card.id),
  });
  return (
    <TextRowBody
      {...props}
      rowRef={(node) => {
        setNodeRef(node);
        setDropRef(node);
      }}
      dragging={isDragging}
      over={isOver}
      dragProps={{ ...listeners, ...attributes }}
    />
  );
}

function TextRowBody({
  card, fresh, isNew, illegal, open, oracle, image, onToggle, onContext, onMore,
  rowRef, dragging, over, dragProps,
}: {
  card: DeckCard;
  fresh?: boolean;
  isNew?: boolean;
  illegal: boolean;
  open: boolean;
  oracle: string | undefined;
  image: string | undefined;
  isOwner: boolean;
  onToggle: () => void;
  onContext: (e: { preventDefault: () => void; clientX: number; clientY: number }) => void;
  onQty: (d: number) => void;
  onMore: (x: number, y: number) => void;
  rowRef?: (node: HTMLElement | null) => void;
  dragging?: boolean;
  over?: boolean;
  dragProps?: Record<string, unknown>;
}) {
  const [face, setFace] = useState<"card" | "oracle">("card");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const { links, mark } = useCardLinks();
  const linked = links?.counts.get(card.oracle_id.toLowerCase()) ?? 0;
  const press = links?.picking ? () => links.onPick(card) : onToggle;

  useEffect(() => {
    if (!open) setFace("card");
  }, [open]);

  function onTouchStart(e: TouchEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    const t = e.changedTouches[0];
    swipe.current = { x: t.clientX, y: t.clientY };
  }

  function onTouchEnd(e: TouchEvent) {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
      setFace((f) => (f === "card" ? "oracle" : "card"));
    }
  }

  return (
    <li
      ref={rowRef}
      data-deck-card={cardKey(card)}
      data-link={mark(card)}
      className={`${styles.cardRow}${dragProps ? ` ${styles.cardRowDrag}` : ""}${illegal ? ` ${styles.cardRowIllegal}` : ""}${open ? ` ${styles.cardRowOpen}` : ""}${over && !dragging ? ` ${styles.cardRowDrop}` : ""}${fresh ? ` ${styles.cardFresh}` : ""}${isNew ? ` ${styles.rowNew}` : ""}`}
      style={dragging ? { opacity: 0.35 } : undefined}
      {...dragProps}
    >
      <div className={styles.cardMain}>
        <div className={styles.cardPrimary}>
          <button
            type="button"
            className={styles.cardThumb}
            aria-expanded={open}
            aria-label={open ? `Hide ${card.name}` : `Show ${card.name}`}
            onClick={press}
            onContextMenu={onContext}
          >
            {image ? <img src={image} alt="" /> : <span className={styles.cardThumbEmpty} />}
          </button>
          <button
            type="button"
            className={styles.cardName}
            aria-expanded={open}
            onClick={press}
            onContextMenu={onContext}
          >
            {card.name}
          </button>
          {isNew ? <span className={styles.newMark}>New</span> : null}
          <span className={styles.cardMana}><ManaCost cost={card.mana_cost} size={14} /></span>
          {card.quantity > 1 ? <span className={styles.qtyMark}>×{card.quantity}</span> : null}
          {links ? (
            <button
              type="button"
              className={`btn-icon ${styles.linkBtn}`}
              data-none={linked ? undefined : ""}
              aria-label={linked ? `${linked} link${linked === 1 ? "" : "s"} of ${card.name}` : `Link ${card.name} to another card`}
              aria-pressed={linked ? mark(card) === "self" : undefined}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                links.onLinks(card);
              }}
            >
              <LinkIcon size={15} />
              {linked || null}
            </button>
          ) : null}
          <button
            type="button"
            className={styles.moreBtn}
            aria-label={`Options for ${card.name}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              onMore(r.left, r.bottom);
            }}
          >
            ⋮
          </button>
        </div>
        {open && (
          <div
            className={styles.cardExpand}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {face === "oracle" ? (
              <div className={styles.oracleFace}>
                <p className={styles.oracleName}>{card.name}</p>
                {card.type_line && <p className={styles.oracleType}>{card.type_line}</p>}
                <div className={styles.oracleBody}>
                  {oracle == null ? "Loading oracle text…" : renderTextWithSymbols(oracle, 15)}
                </div>
              </div>
            ) : image ? (
              <img className={styles.cardExpandImg} src={image} alt={card.name} />
            ) : (
              <div className={styles.oracleFace}>
                <p className={styles.oracleName}>{card.name}</p>
                <div className={styles.oracleBody}>Loading card…</div>
              </div>
            )}
            <div className={styles.expandTools}>
              <p className={styles.swipeHint}>Swipe sideways for {face === "card" ? "oracle text" : "the card"}</p>
              <button
                type="button"
                className={styles.expandToggle}
                onClick={() => setFace((f) => (f === "card" ? "oracle" : "card"))}
              >
                {face === "card" ? "Oracle text" : "Card image"}
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
