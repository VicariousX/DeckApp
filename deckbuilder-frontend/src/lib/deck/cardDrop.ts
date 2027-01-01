import type { DeckBoard, DeckCard, DeckTag } from "../../types/deck";
import { primaryTypeGroup } from "../cards/cardTypes";
import type { DeckGroupMode } from "../deckPreferences";
import { cardKey, moveToBoard, placeBeside } from "./deckState";

/**
 * What dropping cards somewhere means. The screen finds the place under the pointer;
 * this decides what happens there and says it in words. Nothing here touches the page.
 */

export type DropTarget =
  | { kind: "listcol"; board: DeckBoard; colId: string }
  | { kind: "listcol-new"; board: DeckBoard }
  | { kind: "board"; board: DeckBoard }
  | { kind: "group"; board: DeckBoard; groupKey: string };

/** The card a dropped one lands next to, as the list reads on screen. */
export type DropAnchor = { id: string; side: "before" | "after" };

export type DropPlan = {
  /** Left out when every card stays on the board it is on. */
  board?: DeckBoard;
  /** A tag to add, or null to take every tag off. */
  tag?: string | null;
  /** The list to put the cards in. */
  column?: { id: string } | "new";
  anchor?: DropAnchor;
  /** Shown beside the cards while they are held there. */
  says: string;
};

export const BOARD_NAMES: Record<DeckBoard, string> = {
  commander: "Commander",
  main: "Mainboard",
  side: "Sideboard",
  maybe: "Maybeboard",
};

/** The group for cards without a tag. */
export const UNTAGGED = "untagged";

export function listColDropId(board: DeckBoard, colId: string) {
  return `listcol:${board}:${colId}`;
}

export function listColNewDropId(board: DeckBoard) {
  return `listcol-new:${board}`;
}

export function boardDropId(board: DeckBoard) {
  return `board:${board}`;
}

export function groupDropId(board: DeckBoard, groupKey: string) {
  return `group:${board}:${groupKey}`;
}

export function parseDropId(id: string | null | undefined): DropTarget | null {
  const [, kind, board, key] = /^([a-z-]+):([a-z]+)(?::(.*))?$/.exec(id ?? "") ?? [];
  if (!board || !(board in BOARD_NAMES)) return null;
  const at = board as DeckBoard;
  if (kind === "board" || kind === "listcol-new") return { kind, board: at };
  if (!key) return null;
  if (kind === "listcol") return { kind, board: at, colId: key };
  if (kind === "group") return { kind, board: at, groupKey: key };
  return null;
}

export type DropContext = {
  groupMode: DeckGroupMode;
  tags: DeckTag[];
  /** The cards are in the player's own order, so a place between two of them means something. */
  ownOrder: boolean;
  /** The place stands for a tag alone, not for a board. */
  tagOnly?: boolean;
  columnOf: (card: DeckCard) => string | null;
  columnName: (board: DeckBoard, colId: string) => string;
};

/** What dropping these cards here would do. `blocked` says why nothing can, null means nothing would change. */
export function planDrop(
  cards: DeckCard[],
  target: DropTarget,
  anchor: DropAnchor | undefined,
  { groupMode, tags, ownOrder, tagOnly, columnOf, columnName }: DropContext
): DropPlan | { blocked: string } | null {
  if (!cards.length) return null;
  const { board } = target;
  const moves = !tagOnly && cards.some((card) => card.board !== board);
  const toBoard = moves ? `Move to ${BOARD_NAMES[board]}` : "";
  const place = ownOrder ? anchor : undefined;
  const say = (more: string) => [toBoard, toBoard ? more.charAt(0).toLowerCase() + more.slice(1) : more].filter(Boolean).join(", ");

  if (target.kind === "board") {
    const spot = groupMode === "grid" ? place : undefined;
    return moves || spot ? { board, anchor: spot, says: toBoard || "Move here" } : null;
  }
  if (target.kind === "listcol-new") return { board, column: "new", says: say("Start a new list") };
  if (target.kind === "listcol") {
    const joins = moves || cards.some((card) => columnOf(card) !== target.colId);
    if (!joins && !place) return null;
    return {
      board,
      column: { id: target.colId },
      anchor: place,
      says: joins ? say(`Put in ${columnName(board, target.colId)}`) : "Move here",
    };
  }
  if (groupMode === "tag") {
    if (target.groupKey === UNTAGGED) {
      const tagged = cards.some((card) => card.tag_ids?.length);
      if (!tagged && !moves && !place) return null;
      return { board: tagOnly ? undefined : board, tag: tagged ? null : undefined, anchor: place, says: tagged ? say("Remove tags") : toBoard || "Move here" };
    }
    const tag = tags.find((item) => item.id === target.groupKey);
    if (!tag) return null;
    const adds = cards.some((card) => !card.tag_ids?.includes(tag.id));
    if (!adds && !moves && !place) return null;
    return { board: tagOnly ? undefined : board, tag: adds ? tag.id : undefined, anchor: place, says: adds ? say(`Add tag ${tag.name}`) : toBoard || "Move here" };
  }
  const sameType = cards.every((card) => primaryTypeGroup(card.type_line) === target.groupKey);
  if (moves) return { board, anchor: sameType ? place : undefined, says: toBoard };
  if (!sameType) return { blocked: "A card's type can't change" };
  return place ? { board, anchor: place, says: "Move here" } : null;
}

/**
 * Carry out a plan. `ids` are in the order they read on screen, and `descending` says that
 * order runs backwards from the saved one. `landed` has the ids the cards have afterwards,
 * because a card joins the copy that is already on a board.
 */
export function dropCards(
  cards: DeckCard[],
  ids: string[],
  plan: Pick<DropPlan, "board" | "tag" | "anchor">,
  descending = false
): { cards: DeckCard[]; landed: string[] } {
  let next = cards;
  const landed: string[] = [];
  for (const id of ids) {
    const row = next.find((card) => card.id === id);
    if (!row) continue;
    const board = plan.board ?? row.board;
    const key = cardKey({ ...row, board });
    next = moveToBoard(next, id, board);
    const now = next.find((card) => cardKey(card) === key);
    if (now) landed.push(now.id);
  }
  const { tag, anchor } = plan;
  if (tag !== undefined) {
    next = next.map((card) => {
      if (!landed.includes(card.id)) return card;
      if (tag === null) return card.tag_ids?.length ? { ...card, tag_ids: [] } : card;
      return card.tag_ids?.includes(tag) ? card : { ...card, tag_ids: [...(card.tag_ids ?? []), tag] };
    });
  }
  if (anchor) {
    let at = anchor.id;
    let side = descending ? (anchor.side === "before" ? "after" : "before") : anchor.side;
    for (const id of descending ? [...landed].reverse() : landed) {
      if (id === anchor.id) continue;
      next = placeBeside(next, id, at, side);
      at = id;
      side = "after";
    }
  }
  return { cards: next, landed };
}

/** Put one item where another one is, moving the ones between them along. */
export function takePlace<T>(list: T[], from: T, to: T): T[] {
  const at = list.indexOf(to);
  if (from === to || at < 0 || !list.includes(from)) return list;
  const next = list.filter((item) => item !== from);
  next.splice(at, 0, from);
  return next;
}

/** Known items in a saved order. Ones it doesn't mention keep their own order, at the end. */
export function inOrder<T>(list: T[], order: string[], keyOf: (item: T) => string): T[] {
  if (!order.length) return list;
  const rank = new Map(order.map((key, index) => [key, index]));
  const at = (item: T) => rank.get(keyOf(item)) ?? order.length;
  return [...list].sort((a, b) => at(a) - at(b));
}
