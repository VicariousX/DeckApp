import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { ColumnGrip } from "./ColumnGrip";
import { GroupColumns } from "./GroupColumns";
import { ManaCost } from "./ManaCost";
import { useLinkPicking } from "../hooks/useDeckLinks";
import { renderTextWithSymbols } from "../utils/symbols";
import type { DeckCard, DeckBoard } from "../types/deck";
import { boardDropId, groupDropId, listColDropId, listColNewDropId } from "../lib/deck/cardDrop";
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
  /** Cards and columns can be dragged. */
  drag: boolean;
  /** Cards picked to act on together, or null when nobody is picking. */
  picked: ReadonlySet<string> | null;
  onMoveColumn: (board: DeckBoard, from: string, to: string) => void;
  onRenameColumn?: (board: DeckBoard, colId: string, name: string) => void;
  onAddColumn?: (board: DeckBoard) => void;
  onRemoveColumn?: (board: DeckBoard, colId: string) => void;
};

function cardKey(card: DeckCard) {
  return card.id.startsWith("lookup:") ? card.id : `${card.oracle_id.toLowerCase()}:${card.board}`;
}

export function DeckTextView({
  displaySections, groupMode, addTargetBoard, freshKey, newKeys, isOwner, commandGroup, commanderHelp, issuesByOracle,
  expandedId, oracleById, imageFor,
  onToggleOracle, onCardContext, onQty, onMore,
  drag, picked, onMoveColumn, onRenameColumn, onAddColumn, onRemoveColumn,
}: Props) {
  const command = commandGroup ? displaySections.find((board) => board.id === "commander") : undefined;
  const boards = displaySections.filter((board) => board.id !== "commander");
  const parked = boards.filter((board) => {
    if (board.cards.length > 0 || board.id === "main") return false;
    return board.id !== addTargetBoard;
  });
  const visible = boards.filter((board) => !parked.some((item) => item.id === board.id));

  const rows = (cards: DeckCard[]) => (
    <ul className={styles.cardList}>
      {cards.map((c) => (
        <TextRow
          key={c.id}
          card={c}
          fresh={freshKey === cardKey(c)}
          isNew={newKeys?.has(cardKey(c))}
          drag={drag}
          picked={picked?.has(c.id)}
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
          ? rows(board.cards)
          : isOwner ? commanderHelp : <p className={styles.boardZoneEmpty}>No commander.</p>}
      </>
    );
    const className = `${styles.group} ${styles.commandGroup}${groupMode === "none" ? ` ${styles.listCol}` : ""}`;
    return (
      <div key="commander" className={className} data-board="commander" data-drop={drag ? boardDropId("commander") : undefined}>
        {body}
      </div>
    );
  }

  return (
    <div className={styles.textBoardLayout}>
      {visible.map((board) => {
        const columnar = groupMode === "none";
        const commandFirst = command && board.id === "main" ? command : null;
        const keys = board.groups.map((g) => g.key);
        const groupNode = (g: (typeof board.groups)[number]) => {
          const at = keys.indexOf(g.key);
          const grip = drag && <ColumnGrip name={g.label || "Cards"} keys={keys} at={at} onMove={(from, to) => onMoveColumn(board.id, from, to)} />;
          const handle = drag && keys.length > 1 ? "" : undefined;
          const count = g.cards.reduce((n, c) => n + c.quantity, 0);
          const column = (
            <>
              {columnar ? (
                <header className={styles.listColHead} data-col-handle={handle}>
                  {grip}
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
                <h3 className={styles.groupTitle} data-col-handle={handle}>
                  {grip}
                  {g.label}
                  <span className={styles.groupCount}>{count}</span>
                </h3>
              ) : null}
              {g.cards.length === 0 ? (
                <p className={styles.boardZoneEmpty}>{columnar && isOwner ? "Drop cards here" : "Empty"}</p>
              ) : (
                rows(g.cards)
              )}
            </>
          );
          return (
            <div
              key={`${board.id}-${g.key}`}
              className={`${styles.group}${columnar ? ` ${styles.listCol}` : ""}`}
              data-drop={drag ? (columnar ? listColDropId : groupDropId)(board.id, g.key) : undefined}
              data-col={drag ? g.key : undefined}
              data-cols={drag ? board.id : undefined}
              data-col-at={drag ? at : undefined}
              data-col-name={g.label || "Cards"}
            >
              {column}
            </div>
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
                <div className={styles.listColAddWrap} data-drop={drag ? listColNewDropId(board.id) : undefined}>
                  <button
                    type="button"
                    className={styles.listColAdd}
                    aria-label="Add column"
                    onClick={() => onAddColumn?.(board.id)}
                  >
                    + New list
                  </button>
                </div>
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
          <section key={board.id} className={styles.imageBoard} data-board={board.id} data-drop={drag ? boardDropId(board.id) : undefined}>
            {body}
          </section>
        );
      })}
      {isOwner && parked.length > 0 && (
        <div className={styles.emptyBoardRow}>
          {parked.map((board) => (
            <div key={board.id} className={styles.emptyBoardChip} data-drop={drag ? boardDropId(board.id) : undefined}>
              {board.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TextRow({
  card, fresh, isNew, drag, picked, illegal, open, oracle, image, onToggle, onContext, onMore,
}: {
  card: DeckCard;
  fresh?: boolean;
  isNew?: boolean;
  drag: boolean;
  /** Undefined when nobody is picking cards. */
  picked?: boolean;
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
  const [face, setFace] = useState<"card" | "oracle">("card");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const { onPick, mark } = useLinkPicking();
  const press = onPick ? () => onPick(card) : onToggle;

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
      data-deck-card={cardKey(card)}
      data-link={mark(card)}
      data-drag-card={drag ? card.id : undefined}
      data-picked={picked}
      className={`${styles.cardRow}${drag ? ` ${styles.cardRowDrag}` : ""}${illegal ? ` ${styles.cardRowIllegal}` : ""}${open ? ` ${styles.cardRowOpen}` : ""}${fresh ? ` ${styles.cardFresh}` : ""}${isNew ? ` ${styles.rowNew}` : ""}`}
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
            aria-expanded={picked === undefined ? open : undefined}
            aria-pressed={picked}
            onClick={press}
            onContextMenu={onContext}
          >
            {card.name}
          </button>
          {isNew ? <span className={styles.newMark}>New</span> : null}
          <span className={styles.cardMana}><ManaCost cost={card.mana_cost} size={14} /></span>
          {card.quantity > 1 ? <span className={styles.qtyMark}>×{card.quantity}</span> : null}
          <button
            type="button"
            className={styles.moreBtn}
            aria-label={`Options for ${card.name}`}
            data-no-drag=""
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
            data-no-drag=""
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
