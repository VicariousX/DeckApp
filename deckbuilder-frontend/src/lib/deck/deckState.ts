import type { AddDeckCardInput, DeckBoard, DeckCard, DeckTag } from "../../types/deck";
import { normalizeColorIdentity } from "../cards/cardSort";
import { sortCards } from "./boardHelpers";

/**
 * Pure functions over a deck's cards and tags: the edits a player can make,
 * how two versions of a deck are merged, and which writes turn one into the other.
 * Nothing here talks to the network.
 */

export type DeckState = { cards: DeckCard[]; tags: DeckTag[] };

/** The cards one edit touched, as they were and as they became. */
export type CardChange = { before: DeckCard[]; after: DeckCard[] };

export function cardKey(card: { oracle_id: string; board: DeckBoard }) {
  return `${card.oracle_id.toLowerCase()}:${card.board}`;
}

/**
 * Find a card the screen is holding a copy of. The id can change when the same
 * card turns out to be saved already, so the card and its board are the fallback.
 */
export function findCard(cards: DeckCard[], card: DeckCard): DeckCard | undefined {
  return cards.find((row) => row.id === card.id) ?? cards.find((row) => cardKey(row) === cardKey(card));
}

function union(a: string[] = [], b: string[] = []) {
  return [...new Set([...a, ...b])];
}

function sameSet(a: string[] = [], b: string[] = []) {
  return a.length === b.length && a.every((item) => b.includes(item));
}

function sameList(a: string[] | null | undefined, b: string[] | null | undefined) {
  return (a ?? null) === (b ?? null) || (a != null && b != null && a.join() === b.join());
}

function nextSort(cards: DeckCard[], board: DeckBoard) {
  return cards.reduce((max, row) => (row.board === board ? Math.max(max, (row.sort_order ?? 0) + 1) : max), 0);
}

function byName(tags: DeckTag[]) {
  return [...tags].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Edits
// ---------------------------------------------------------------------------

export type NewCard = AddDeckCardInput & { quantity: number; board: DeckBoard };

/** Add copies. A card already on that board gains quantity and takes the new printing if asked to. */
export function addCards(
  cards: DeckCard[],
  deckId: string,
  inputs: NewCard[],
  options: { usePrinting?: boolean } = {}
): DeckCard[] {
  const next = [...cards];
  for (const input of inputs) {
    const oracle_id = (input.oracle_id ?? "").toLowerCase();
    if (!oracle_id || input.quantity <= 0) continue;
    const identity = input.color_identity == null ? null : normalizeColorIdentity(input.color_identity);
    const at = next.findIndex((row) => cardKey(row) === cardKey({ oracle_id, board: input.board }));
    if (at >= 0) {
      const row = next[at];
      next[at] = {
        ...row,
        quantity: row.quantity + input.quantity,
        scryfall_id: (options.usePrinting && input.scryfall_id) || row.scryfall_id,
        color_identity: row.color_identity ?? identity,
      };
      continue;
    }
    next.push({
      id: crypto.randomUUID(),
      deck_id: deckId,
      oracle_id,
      scryfall_id: input.scryfall_id,
      name: input.name,
      type_line: input.type_line ?? "",
      mana_cost: input.mana_cost ?? null,
      cmc: input.cmc ?? null,
      quantity: input.quantity,
      board: input.board,
      sort_order: nextSort(next, input.board),
      notes: null,
      color_identity: identity,
      created_at: "",
      updated_at: "",
      tag_ids: [],
    });
  }
  return next;
}

export function setQuantity(cards: DeckCard[], id: string, quantity: number): DeckCard[] {
  if (quantity <= 0) return cards.filter((row) => row.id !== id);
  return cards.map((row) => (row.id === id && row.quantity !== quantity ? { ...row, quantity } : row));
}

/** Move a card to the end of another board. It joins the copy that is already there, if any. */
export function moveToBoard(cards: DeckCard[], id: string, board: DeckBoard): DeckCard[] {
  const source = cards.find((row) => row.id === id);
  if (!source || source.board === board) return cards;
  const there = cards.find((row) => cardKey(row) === cardKey({ ...source, board }));
  if (!there) {
    const sort_order = nextSort(cards, board);
    return cards.map((row) => (row.id === id ? { ...row, board, sort_order } : row));
  }
  return cards
    .filter((row) => row.id !== id)
    .map((row) =>
      row.id === there.id
        ? { ...row, quantity: row.quantity + source.quantity, tag_ids: union(row.tag_ids, source.tag_ids) }
        : row
    );
}

/** Put a card directly before or after another one on the same board. */
export function placeBeside(cards: DeckCard[], id: string, anchorId: string, side: "before" | "after"): DeckCard[] {
  const source = cards.find((row) => row.id === id);
  const anchor = cards.find((row) => row.id === anchorId);
  if (!source || !anchor || source === anchor || source.board !== anchor.board) return cards;
  const order = sortCards(cards.filter((row) => row.board === source.board && row.id !== id));
  order.splice(order.indexOf(anchor) + (side === "after" ? 1 : 0), 0, source);
  const place = new Map(order.map((row, index) => [row.id, index]));
  return cards.map((row) => {
    const sort_order = place.get(row.id);
    return sort_order === undefined || sort_order === row.sort_order ? row : { ...row, sort_order };
  });
}

export function toggleTag(cards: DeckCard[], id: string, tagId: string): DeckCard[] {
  return cards.map((row) => {
    if (row.id !== id) return row;
    const have = row.tag_ids ?? [];
    return { ...row, tag_ids: have.includes(tagId) ? have.filter((item) => item !== tagId) : [...have, tagId] };
  });
}

/** Make the list match an older copy of it. Cards still in the deck keep their id, order and tags. */
export function restoreCards(cards: DeckCard[], deckId: string, list: NewCard[]): DeckCard[] {
  const wanted = addCards([], deckId, list);
  const have = new Map(cards.map((row) => [cardKey(row), row]));
  const kept: DeckCard[] = [];
  const missing: DeckCard[] = [];
  for (const row of wanted) {
    const hit = have.get(cardKey(row));
    if (hit) kept.push({ ...hit, quantity: row.quantity, scryfall_id: row.scryfall_id });
    else missing.push(row);
  }
  for (const row of missing) kept.push({ ...row, sort_order: nextSort(kept, row.board) });
  return kept;
}

// ---------------------------------------------------------------------------
// Comparing and merging
// ---------------------------------------------------------------------------

/** Columns a player's edit can change on a saved card. Tags are compared separately. */
const FIELDS = ["quantity", "board", "sort_order", "scryfall_id", "color_identity"] as const;
export type CardPatch = Partial<Pick<DeckCard, (typeof FIELDS)[number]>>;

function patchBetween(from: DeckCard, to: DeckCard): CardPatch | null {
  const patch: CardPatch = {};
  if (from.quantity !== to.quantity) patch.quantity = to.quantity;
  if (from.board !== to.board) patch.board = to.board;
  if (from.sort_order !== to.sort_order) patch.sort_order = to.sort_order;
  if (from.scryfall_id !== to.scryfall_id) patch.scryfall_id = to.scryfall_id;
  if (!sameList(from.color_identity, to.color_identity)) patch.color_identity = to.color_identity;
  return Object.keys(patch).length ? patch : null;
}

/** What an edit did, or null when it changed nothing. */
export function changeBetween(before: DeckCard[], after: DeckCard[]): CardChange | null {
  const was = new Map(before.map((row) => [row.id, row]));
  const now = new Map(after.map((row) => [row.id, row]));
  const differs = (a: DeckCard | undefined, b: DeckCard | undefined) =>
    !a || !b || (a !== b && (patchBetween(a, b) !== null || !sameSet(a.tag_ids, b.tag_ids)));
  const change = {
    before: before.filter((row) => differs(row, now.get(row.id))),
    after: after.filter((row) => differs(was.get(row.id), row)),
  };
  return change.before.length || change.after.length ? change : null;
}

/** True when the edit changed which cards are in the deck, rather than only their order or tags. */
export function changesList(change: CardChange) {
  const list = (rows: DeckCard[]) => rows.map((row) => `${cardKey(row)}:${row.quantity}`).sort().join();
  return list(change.before) !== list(change.after);
}

function mergeCard(base: DeckCard, mine: DeckCard, theirs: DeckCard): DeckCard {
  return {
    ...theirs,
    ...patchBetween(base, mine),
    quantity:
      mine.quantity === base.quantity
        ? theirs.quantity
        : Math.max(1, theirs.quantity + mine.quantity - base.quantity),
    tag_ids: union(
      (theirs.tag_ids ?? []).filter((id) => !(base.tag_ids ?? []).includes(id) || (mine.tag_ids ?? []).includes(id)),
      (mine.tag_ids ?? []).filter((id) => !(base.tag_ids ?? []).includes(id))
    ),
  };
}

/** What the server held before the edits we still have to send, given what a dropped connection may have saved. */
function settleBase(base: DeckCard | undefined, sent: DeckCard | undefined, theirs: DeckCard): DeckCard | undefined {
  if (!sent) return base;
  if (!base) return sent;
  const landed = Object.fromEntries(
    FIELDS.filter((field) => sent[field] === theirs[field]).map((field) => [field, sent[field]])
  );
  const has = (row: DeckCard, id: string) => (row.tag_ids ?? []).includes(id);
  const tag_ids = union(base.tag_ids, sent.tag_ids).filter((id) =>
    has(theirs, id) === has(sent, id) ? has(sent, id) : has(base, id)
  );
  return { ...base, ...landed, tag_ids };
}

/**
 * Apply the changes from `base` to `mine` on top of `theirs`.
 *
 * `attempted` is the version we were sending when the connection dropped, if any.
 * The server may or may not have it, so a row that already matches it counts as
 * our own write and is not applied a second time.
 */
export function mergeCards(
  base: DeckCard[],
  mine: DeckCard[],
  theirs: DeckCard[],
  attempted: DeckCard[] | null = null
): { cards: DeckCard[]; aliases: Map<string, string> } {
  const baseById = new Map(base.map((row) => [row.id, row]));
  const mineById = new Map(mine.map((row) => [row.id, row]));
  const sentById = new Map((attempted ?? []).map((row) => [row.id, row]));
  const out: DeckCard[] = [];

  for (const row of theirs) {
    const own = mineById.get(row.id);
    const from = settleBase(baseById.get(row.id), sentById.get(row.id), row);
    if (!own) {
      if (!from) out.push(row);
      continue;
    }
    out.push(
      from
        ? mergeCard(from, own, row)
        : { ...row, quantity: row.quantity + own.quantity, tag_ids: union(row.tag_ids, own.tag_ids) }
    );
  }

  const theirIds = new Set(theirs.map((row) => row.id));
  for (const row of mine) {
    if (theirIds.has(row.id)) continue;
    const from = baseById.get(row.id);
    // Gone from the server: it stays gone, unless we changed the card in the meantime
    // or it was our own removal that has been taken back.
    const ownRemoval = attempted !== null && !sentById.has(row.id);
    if (from && !ownRemoval && from.quantity === row.quantity && from.board === row.board) continue;
    out.push(row);
  }
  return joinDuplicates(out, theirIds);
}

/** A deck holds one row per card and board. Extra rows join the first one, or the saved one. */
function joinDuplicates(cards: DeckCard[], savedIds: Set<string>) {
  const aliases = new Map<string, string>();
  const keep = new Map<string, DeckCard>();
  for (const row of cards) {
    const key = cardKey(row);
    const hit = keep.get(key);
    if (!hit) {
      keep.set(key, row);
      continue;
    }
    const [stays, goes] = !savedIds.has(hit.id) && savedIds.has(row.id) ? [row, hit] : [hit, row];
    keep.set(key, {
      ...stays,
      quantity: hit.quantity + row.quantity,
      tag_ids: union(stays.tag_ids, goes.tag_ids),
    });
    aliases.set(goes.id, stays.id);
  }
  return { cards: [...keep.values()], aliases };
}

function mergeTags(base: DeckTag[], mine: DeckTag[], theirs: DeckTag[], attempted: DeckTag[]) {
  const baseById = new Map(base.map((tag) => [tag.id, tag]));
  const mineById = new Map(mine.map((tag) => [tag.id, tag]));
  const sent = new Set(attempted.map((tag) => tag.id));
  const theirIds = new Set(theirs.map((tag) => tag.id));
  const aliases = new Map<string, string>();
  const out: DeckTag[] = [];
  for (const tag of theirs) {
    const own = mineById.get(tag.id);
    const from = baseById.get(tag.id);
    if (!own) {
      if (!from && !sent.has(tag.id)) out.push(tag);
      continue;
    }
    out.push(from && own.name === from.name ? tag : { ...tag, name: own.name });
  }
  for (const tag of mine) {
    if (theirIds.has(tag.id) || baseById.has(tag.id)) continue;
    const same = out.find((item) => item.name === tag.name);
    if (same) aliases.set(tag.id, same.id);
    else out.push(tag);
  }
  return { tags: byName(out), aliases };
}

/** Carry unsaved edits over to a fresh copy from the server. */
export function mergeState(
  base: DeckState,
  mine: DeckState,
  theirs: DeckState,
  attempted: DeckState | null = null
): DeckState & { cardAliases: Map<string, string>; tagAliases: Map<string, string> } {
  const tags = mergeTags(base.tags, mine.tags, theirs.tags, attempted?.tags ?? []);
  const cards = mergeCards(base.cards, mine.cards, theirs.cards, attempted?.cards ?? null);
  return {
    tags: tags.tags,
    cards: cleanTagIds(cards.cards, tags.tags, tags.aliases),
    cardAliases: cards.aliases,
    tagAliases: tags.aliases,
  };
}

/** Follow renamed tag ids and drop the ones that no longer exist. */
export function cleanTagIds(cards: DeckCard[], tags: DeckTag[], aliases: Map<string, string> = new Map()): DeckCard[] {
  const known = new Set(tags.map((tag) => tag.id));
  return cards.map((row) => {
    const have = row.tag_ids ?? [];
    const next = [...new Set(have.map((id) => aliases.get(id) ?? id))].filter((id) => known.has(id));
    return sameSet(have, next) ? row : { ...row, tag_ids: next };
  });
}

/** Point an undo step at the ids its cards and tags have now. */
export function renameChange(change: CardChange, cardIds: Map<string, string>, tagIds: Map<string, string>): CardChange {
  const rename = (rows: DeckCard[]) =>
    rows.map((row) => ({
      ...row,
      id: cardIds.get(row.id) ?? row.id,
      tag_ids: (row.tag_ids ?? []).map((id) => tagIds.get(id) ?? id),
    }));
  return { before: rename(change.before), after: rename(change.after) };
}

/** Take one step back, leaving everything the step did not touch as it is. */
export function revertChange(state: DeckState, change: CardChange): DeckState {
  const { cards } = mergeCards(change.after, change.before, state.cards);
  // Taking back an added card leaves any copies that came from somewhere else.
  const kept = new Set(change.before.map((row) => row.id));
  for (const added of change.after) {
    const now = kept.has(added.id) ? undefined : state.cards.find((row) => row.id === added.id);
    if (now && now.quantity > added.quantity) cards.push({ ...now, quantity: now.quantity - added.quantity });
  }
  return { ...state, cards: cleanTagIds(cards, state.tags) };
}

export function repeatChange(state: DeckState, change: CardChange): DeckState {
  return revertChange(state, { before: change.after, after: change.before });
}

// ---------------------------------------------------------------------------
// Tags on the deck itself
// ---------------------------------------------------------------------------

export function newTag(deckId: string, name: string): DeckTag {
  return { id: crypto.randomUUID(), deck_id: deckId, name, color: "#888888", created_at: "", profile_tag_id: null };
}

export function addTag(state: DeckState, tag: DeckTag): DeckState {
  return { ...state, tags: byName([...state.tags, tag]) };
}

export function renameTag(state: DeckState, id: string, name: string): DeckState {
  return { ...state, tags: byName(state.tags.map((tag) => (tag.id === id ? { ...tag, name } : tag))) };
}

export function removeTag(state: DeckState, id: string): DeckState {
  const tags = state.tags.filter((tag) => tag.id !== id);
  return { tags, cards: cleanTagIds(state.cards, tags) };
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export type TagLink = { deck_card_id: string; tag_id: string };

export type DeckWrite =
  | { kind: "deleteTags"; ids: string[] }
  | { kind: "renameTag"; id: string; name: string }
  | { kind: "insertTags"; tags: DeckTag[] }
  | { kind: "updateCard"; id: string; patch: CardPatch }
  | { kind: "deleteCards"; ids: string[] }
  | { kind: "insertCards"; cards: DeckCard[] }
  | { kind: "unlinkTag"; tagId: string; cardIds: string[] }
  | { kind: "linkTags"; links: TagLink[] };

/** What the server holds once a write has gone through. */
export function applyWrite(state: DeckState, write: DeckWrite): DeckState {
  const { cards, tags } = state;
  const patchTags = (id: string, change: (have: string[]) => string[]) => (row: DeckCard) =>
    row.id === id ? { ...row, tag_ids: change(row.tag_ids ?? []) } : row;
  switch (write.kind) {
    case "deleteTags":
      return write.ids.reduce(removeTag, state);
    case "renameTag":
      return renameTag(state, write.id, write.name);
    case "insertTags":
      return { cards, tags: byName([...tags, ...write.tags]) };
    case "updateCard":
      return { tags, cards: cards.map((row) => (row.id === write.id ? { ...row, ...write.patch } : row)) };
    case "deleteCards":
      return { tags, cards: cards.filter((row) => !write.ids.includes(row.id)) };
    case "insertCards":
      return { tags, cards: [...cards, ...write.cards.map((row) => ({ ...row, tag_ids: [] }))] };
    case "unlinkTag":
      return {
        tags,
        cards: cards.map((row) =>
          write.cardIds.includes(row.id)
            ? { ...row, tag_ids: (row.tag_ids ?? []).filter((id) => id !== write.tagId) }
            : row
        ),
      };
    case "linkTags":
      return {
        tags,
        cards: write.links.reduce(
          (list, link) => list.map(patchTags(link.deck_card_id, (have) => union(have, [link.tag_id]))),
          cards
        ),
      };
  }
}

/** Put the screen back to what the server has for everything a refused write touched. */
export function dropWrite(view: DeckState, saved: DeckState, write: DeckWrite): DeckState {
  if (write.kind === "deleteTags" || write.kind === "renameTag" || write.kind === "insertTags") {
    const ids =
      write.kind === "deleteTags" ? write.ids : write.kind === "renameTag" ? [write.id] : write.tags.map((tag) => tag.id);
    const tags = byName([
      ...view.tags.filter((tag) => !ids.includes(tag.id)),
      ...saved.tags.filter((tag) => ids.includes(tag.id)),
    ]);
    const savedCards = new Map(saved.cards.map((row) => [row.id, row]));
    const cards =
      write.kind !== "deleteTags"
        ? view.cards
        : view.cards.map((row) => ({
            ...row,
            tag_ids: union(row.tag_ids, (savedCards.get(row.id)?.tag_ids ?? []).filter((id) => ids.includes(id))),
          }));
    return { tags, cards: cleanTagIds(cards, tags) };
  }
  const ids = new Set(
    write.kind === "updateCard"
      ? [write.id]
      : write.kind === "deleteCards"
        ? write.ids
        : write.kind === "insertCards"
          ? write.cards.map((row) => row.id)
          : write.kind === "unlinkTag"
            ? write.cardIds
            : write.links.map((link) => link.deck_card_id)
  );
  const { cards } = joinDuplicates(
    [...saved.cards.filter((row) => ids.has(row.id)), ...view.cards.filter((row) => !ids.has(row.id))],
    new Set(saved.cards.map((row) => row.id))
  );
  return { tags: view.tags, cards: cleanTagIds(cards, view.tags) };
}

/**
 * Order changes so that no two rows ever claim the same slot. Each round can run
 * at once. `stuck` holds rows that wait on each other in a circle.
 */
function inRounds<T extends { from: string; to: string }>(moves: T[], taken: Set<string>) {
  const rounds: T[][] = [];
  let left = moves;
  while (left.length) {
    const ready = left.filter((move) => !taken.has(move.to));
    if (!ready.length) break;
    for (const move of ready) {
      taken.delete(move.from);
      taken.add(move.to);
    }
    rounds.push(ready);
    left = left.filter((move) => !ready.includes(move));
  }
  return { rounds, stuck: left };
}

/**
 * The writes that turn `saved` into `view`. Groups run one after another and the
 * writes inside a group do not depend on each other. Quantities go up before a
 * merged card is deleted, so stopping half way never loses a copy.
 */
export function planWrites(saved: DeckState, view: DeckState): DeckWrite[][] {
  const groups: DeckWrite[][] = [];
  let state = saved;
  const push = (group: DeckWrite[]) => {
    if (!group.length) return;
    groups.push(group);
    state = group.reduce(applyWrite, state);
  };

  const viewTags = new Map(view.tags.map((tag) => [tag.id, tag]));
  const savedTags = new Map(saved.tags.map((tag) => [tag.id, tag]));
  const goneTags = saved.tags.filter((tag) => !viewTags.has(tag.id)).map((tag) => tag.id);
  if (goneTags.length) push([{ kind: "deleteTags", ids: goneTags }]);
  const renames = state.tags
    .filter((tag) => viewTags.get(tag.id)!.name !== tag.name)
    .map((tag) => ({ id: tag.id, from: tag.name, to: viewTags.get(tag.id)!.name }));
  const tagRounds = inRounds(renames, new Set(state.tags.map((tag) => tag.name)));
  for (const round of [...tagRounds.rounds, tagRounds.stuck]) {
    push(round.map(({ id, to }) => ({ kind: "renameTag", id, name: to })));
  }
  const newTags = view.tags.filter((tag) => !savedTags.has(tag.id));
  if (newTags.length) push([{ kind: "insertTags", tags: newTags }]);

  const viewCards = new Map(view.cards.map((row) => [row.id, row]));
  const inPlace: DeckWrite[] = [];
  const moves: { id: string; from: string; to: string; patch: CardPatch }[] = [];
  for (const row of state.cards) {
    const target = viewCards.get(row.id);
    const patch = target && patchBetween(row, target);
    if (!patch) continue;
    if (patch.board) moves.push({ id: row.id, from: cardKey(row), to: cardKey(target), patch });
    else inPlace.push({ kind: "updateCard", id: row.id, patch });
  }
  push(inPlace);
  const gone = state.cards.filter((row) => !viewCards.has(row.id)).map((row) => row.id);
  if (gone.length) push([{ kind: "deleteCards", ids: gone }]);
  const cardRounds = inRounds(moves, new Set(state.cards.map(cardKey)));
  for (const round of cardRounds.rounds) {
    push(round.map(({ id, patch }) => ({ kind: "updateCard", id, patch })));
  }
  // Two copies trading boards: take them out and put them back where they belong.
  if (cardRounds.stuck.length) push([{ kind: "deleteCards", ids: cardRounds.stuck.map((move) => move.id) }]);
  const have = new Set(state.cards.map((row) => row.id));
  const fresh = view.cards.filter((row) => !have.has(row.id));
  if (fresh.length) push([{ kind: "insertCards", cards: fresh }]);

  const unlink = new Map<string, string[]>();
  const links: TagLink[] = [];
  for (const row of state.cards) {
    const want = viewCards.get(row.id)?.tag_ids ?? [];
    const now = row.tag_ids ?? [];
    for (const id of now) if (!want.includes(id)) unlink.set(id, [...(unlink.get(id) ?? []), row.id]);
    for (const id of want) if (!now.includes(id)) links.push({ deck_card_id: row.id, tag_id: id });
  }
  const tagWrites: DeckWrite[] = [...unlink].map(([tagId, cardIds]) => ({ kind: "unlinkTag", tagId, cardIds }));
  if (links.length) tagWrites.push({ kind: "linkTags", links });
  push(tagWrites);
  return groups;
}
