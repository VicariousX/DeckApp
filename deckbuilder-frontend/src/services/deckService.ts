import { supabase } from "../lib/supabaseClient";
import { normalizeColorIdentity, type ColorLetter } from "../lib/cards/cardSort";
import { fetchCollectionByIds } from "../lib/scryfallApi";
import { ensureProfileTags } from "./profileTags";
import type {
  AddDeckCardInput,
  CreateDeckInput,
  Deck,
  DeckBoard,
  DeckCard,
  DeckDetail,
  DeckTag,
} from "../types/deck";

export async function listPublicDecks(): Promise<{ decks: Deck[]; error: string | null }> {
  const { data, error } = await supabase
    .from("decks")
    .select("*")
    .eq("is_public", true)
    .order("updated_at", { ascending: false })
    .limit(60);
  if (error) return { decks: [], error: error.message };
  return { decks: (data ?? []) as Deck[], error: null };
}

export async function cloneDeck(
  sourceId: string,
  userId: string,
  opts: { branch?: boolean } = {}
): Promise<{ deck: Deck | null; error: string | null }> {
  const { detail, error } = await fetchDeckDetail(sourceId);
  if (error || !detail) return { deck: null, error: error ?? "Deck not found." };
  const name = opts.branch ? `${detail.deck.name} branch` : `Copy of ${detail.deck.name}`;
  const created = await createDeck(userId, {
    name,
    format: detail.deck.format,
    description: opts.branch
      ? `Branched from ${detail.deck.name}`
      : `Copied from ${detail.deck.name}`,
    is_public: false,
  });
  if (!created.deck) return created;
  for (const card of detail.cards) {
    await addCardToDeck(created.deck.id, {
      oracle_id: card.oracle_id,
      scryfall_id: card.scryfall_id,
      name: card.name,
      type_line: card.type_line,
      mana_cost: card.mana_cost,
      cmc: card.cmc,
      quantity: card.quantity,
      board: card.board,
      color_identity: card.color_identity ?? null,
    });
  }
  return created;
}

export async function listMyDecks(
  userId: string
): Promise<{ decks: Deck[]; error: string | null }> {
  const { data, error } = await supabase
    .from("decks")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) return { decks: [], error: error.message };
  return { decks: (data ?? []) as Deck[], error: null };
}

export type DeckCover = { name: string; scryfallId: string };

/** Commander printings for a library page. One query, not every card. */
export async function listCommandersForDecks(
  deckIds: string[]
): Promise<Record<string, DeckCover[]>> {
  const out: Record<string, DeckCover[]> = {};
  if (deckIds.length === 0) return out;
  const { data, error } = await supabase
    .from("deck_cards")
    .select("deck_id, name, scryfall_id, sort_order")
    .eq("board", "commander")
    .in("deck_id", deckIds)
    .order("sort_order", { ascending: true });
  if (error || !data) return out;
  for (const row of data) {
    const id = row.deck_id as string;
    const list = out[id] ?? [];
    list.push({ name: row.name as string, scryfallId: row.scryfall_id as string });
    out[id] = list;
  }
  return out;
}

const COLOR_SYNC = new Map<string, ReturnType<typeof setTimeout>>();

function identityOf(value: string[] | null | undefined): string[] | null {
  if (value == null) return null;
  return normalizeColorIdentity(value);
}

/** Drop the finished mark now, then recompute color after the burst of edits settles. */
async function noteDeckEdit(deckId: string) {
  await supabase.from("decks").update({ completed_at: null }).eq("id", deckId);
  const pending = COLOR_SYNC.get(deckId);
  if (pending) clearTimeout(pending);
  COLOR_SYNC.set(
    deckId,
    setTimeout(() => {
      COLOR_SYNC.delete(deckId);
      void syncDeckColor(deckId);
    }, 400)
  );
}

export async function setDeckComplete(deckId: string, complete: boolean) {
  const completed_at = complete ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from("decks")
    .update({ completed_at })
    .eq("id", deckId)
    .select("*")
    .single();
  if (error) return { deck: null as Deck | null, error: error.message };
  return { deck: data as Deck, error: null };
}

/** Commanders define the identity when the deck has any. Otherwise every card does. */
export async function syncDeckColor(
  deckId: string
): Promise<{ color_identity: ColorLetter[]; colors_known: boolean } | null> {
  const { data, error } = await supabase
    .from("deck_cards")
    .select("id, board, scryfall_id, color_identity")
    .eq("deck_id", deckId);
  if (error || !data) return null;

  const rows = data as {
    id: string;
    board: string;
    scryfall_id: string;
    color_identity: string[] | null;
  }[];
  const unknown = [...new Set(rows.filter((row) => row.color_identity == null).map((row) => row.scryfall_id))];
  if (unknown.length > 0) {
    const { cards } = await fetchCollectionByIds(unknown);
    const byId = new Map(
      cards.filter((card) => card.id).map((card) => [card.id.toLowerCase(), normalizeColorIdentity(card.color_identity)])
    );
    const found = rows.filter((row) => row.color_identity == null && byId.has(row.scryfall_id.toLowerCase()));
    for (let i = 0; i < found.length; i += 20) {
      await Promise.all(
        found.slice(i, i + 20).map(async (row) => {
          const identity = byId.get(row.scryfall_id.toLowerCase()) ?? [];
          row.color_identity = identity;
          await supabase.from("deck_cards").update({ color_identity: identity }).eq("id", row.id);
        })
      );
    }
  }

  const commanders = rows.filter((row) => row.board === "commander");
  const source = commanders.length > 0 ? commanders : rows;
  if (source.some((row) => row.color_identity == null)) return null;
  const have = new Set<string>();
  for (const row of source) {
    for (const letter of normalizeColorIdentity(row.color_identity)) have.add(letter);
  }
  const color_identity = (["W", "U", "B", "R", "G"] as const).filter((letter) => have.has(letter));
  const { error: writeErr } = await supabase
    .from("decks")
    .update({ color_identity, colors_known: true })
    .eq("id", deckId);
  if (writeErr) return null;
  return { color_identity, colors_known: true };
}

export async function createDeck(
  userId: string,
  input: CreateDeckInput
): Promise<{ deck: Deck | null; error: string | null }> {
  const name = input.name.trim();
  if (!name) return { deck: null, error: "Deck name is required." };

  const { data, error } = await supabase
    .from("decks")
    .insert({
      user_id: userId,
      name,
      description: input.description?.trim() ?? "",
      format: input.format?.trim() || "commander",
      is_public: input.is_public ?? false,
    })
    .select("*")
    .single();

  if (error) return { deck: null, error: error.message };
  await ensureProfileTags(data.id as string, userId);
  return { deck: data as Deck, error: null };
}

export async function deleteDeck(
  deckId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("decks").delete().eq("id", deckId);
  if (!error) forgetDeckDetail(deckId);
  return { error: error?.message ?? null };
}

export async function updateDeck(
  deckId: string,
  patch: Partial<Pick<Deck, "name" | "description" | "format" | "is_public">>
): Promise<{ deck: Deck | null; error: string | null }> {
  const { data, error } = await supabase
    .from("decks")
    .update(patch)
    .eq("id", deckId)
    .select("*")
    .single();
  if (error) return { deck: null, error: error.message };
  return { deck: data as Deck, error: null };
}

const deckCache = new Map<string, DeckDetail>();
const deckImageCache = new Map<string, Record<string, string>>();

export function peekDeckDetail(deckId: string): DeckDetail | null {
  return deckCache.get(deckId) ?? null;
}

export function rememberDeckDetail(detail: DeckDetail) {
  if (detail.deck.id) deckCache.set(detail.deck.id, detail);
}

export function peekDeckImages(deckId: string): Record<string, string> {
  return deckImageCache.get(deckId) ?? {};
}

export function rememberDeckImages(deckId: string, urls: Record<string, string>) {
  deckImageCache.set(deckId, urls);
}

export function forgetDeckDetail(deckId: string) {
  deckCache.delete(deckId);
  deckImageCache.delete(deckId);
}

export async function fetchDeckIdentity(deckId: string): Promise<{ colors: string[] | null; known: boolean } | null> {
  const { data, error } = await supabase
    .from("decks")
    .select("color_identity, colors_known")
    .eq("id", deckId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as { color_identity?: string[] | null; colors_known?: boolean };
  return { colors: row.color_identity ?? [], known: row.colors_known === true || (row.color_identity?.length ?? 0) > 0 };
}

export async function fetchDeckDetail(
  deckId: string
): Promise<{ detail: DeckDetail | null; error: string | null }> {
  const { data: deck, error: deckErr } = await supabase
    .from("decks")
    .select("*")
    .eq("id", deckId)
    .maybeSingle();

  if (deckErr) return { detail: null, error: deckErr.message };
  if (!deck) return { detail: null, error: "Deck not found." };

  let cardsQuery = await supabase
    .from("deck_cards")
    .select("*")
    .eq("deck_id", deckId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  // Fallback if sort_order migration not applied yet
  if (cardsQuery.error && /sort_order/i.test(cardsQuery.error.message)) {
    cardsQuery = await supabase
      .from("deck_cards")
      .select("*")
      .eq("deck_id", deckId)
      .order("name", { ascending: true });
  }

  const { data: cards, error: cardsErr } = cardsQuery;
  if (cardsErr) return { detail: null, error: cardsErr.message };

  const { data: tags, error: tagsErr } = await supabase
    .from("deck_tags")
    .select("*")
    .eq("deck_id", deckId)
    .order("name", { ascending: true });

  if (tagsErr) return { detail: null, error: tagsErr.message };

  const cardIds = (cards ?? []).map((c) => c.id as string);
  let tagLinks: { deck_card_id: string; tag_id: string }[] = [];
  if (cardIds.length > 0) {
    const { data: links, error: linkErr } = await supabase
      .from("deck_card_tags")
      .select("deck_card_id, tag_id")
      .in("deck_card_id", cardIds);
    if (linkErr) return { detail: null, error: linkErr.message };
    tagLinks = (links ?? []) as { deck_card_id: string; tag_id: string }[];
  }

  const tagsByCard = new Map<string, string[]>();
  for (const link of tagLinks) {
    const list = tagsByCard.get(link.deck_card_id) ?? [];
    list.push(link.tag_id);
    tagsByCard.set(link.deck_card_id, list);
  }

  const enriched: DeckCard[] = ((cards ?? []) as DeckCard[]).map((c) => ({
    ...c,
    sort_order: typeof c.sort_order === "number" ? c.sort_order : 0,
    tag_ids: tagsByCard.get(c.id) ?? [],
  }));

  const detail: DeckDetail = {
    deck: deck as Deck,
    cards: enriched,
    tags: (tags ?? []) as DeckTag[],
  };
  rememberDeckDetail(detail);
  return { detail, error: null };
}

export async function addCardToDeck(
  deckId: string,
  input: AddDeckCardInput
): Promise<{ card: DeckCard | null; error: string | null }> {
  const board = input.board ?? "main";
  const quantity = input.quantity ?? 1;
  const known = identityOf(input.color_identity);

  // Upsert quantity if same DeckApp identity (oracle) already on same board
  const oracleId = (input.oracle_id ?? "").toLowerCase();
  const { data: existing } = await supabase
    .from("deck_cards")
    .select("*")
    .eq("deck_id", deckId)
    .eq("oracle_id", oracleId)
    .eq("board", board)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabase
      .from("deck_cards")
      .update({
        quantity: (existing.quantity as number) + quantity,
        ...(existing.color_identity == null && known ? { color_identity: known } : {}),
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) return { card: null, error: error.message };
    await noteDeckEdit(deckId);
    return {
      card: {
        ...(data as DeckCard),
        sort_order: (data as DeckCard).sort_order ?? 0,
        tag_ids: [],
      },
      error: null,
    };
  }

  // Append to end of board order
  const { data: maxRow } = await supabase
    .from("deck_cards")
    .select("sort_order")
    .eq("deck_id", deckId)
    .eq("board", board)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextSort =
    typeof maxRow?.sort_order === "number" ? maxRow.sort_order + 1 : 0;

  const { data, error } = await supabase
    .from("deck_cards")
    .insert({
      deck_id: deckId,
      oracle_id: oracleId,
      scryfall_id: input.scryfall_id,
      name: input.name,
      type_line: input.type_line ?? "",
      mana_cost: input.mana_cost ?? null,
      cmc: input.cmc ?? null,
      quantity,
      board,
      sort_order: nextSort,
      color_identity: known,
    })
    .select("*")
    .single();

  if (error) return { card: null, error: error.message };
  await noteDeckEdit(deckId);
  return {
    card: {
      ...(data as DeckCard),
      sort_order: (data as DeckCard).sort_order ?? nextSort,
      tag_ids: [],
    },
    error: null,
  };
}

/** Insert new rows and raise quantities for cards already in the deck. One edit mark. */
export async function addCardsToDeck(
  deckId: string,
  inputs: AddDeckCardInput[]
): Promise<{ cards: DeckCard[]; error: string | null }> {
  const grouped = new Map<string, AddDeckCardInput & { quantity: number; oracle_id: string }>();
  for (const input of inputs) {
    const oracleId = (input.oracle_id ?? "").toLowerCase();
    if (!oracleId) continue;
    const board = input.board ?? "main";
    const key = `${oracleId}:${board}`;
    const hit = grouped.get(key);
    const quantity = input.quantity ?? 1;
    if (hit) hit.quantity += quantity;
    else grouped.set(key, { ...input, oracle_id: oracleId, board, quantity });
  }
  const batch = [...grouped.values()];
  if (!batch.length) return { cards: [], error: null };

  const oracles = [...new Set(batch.map((row) => row.oracle_id))];
  const { data: existingRows, error: readError } = await supabase
    .from("deck_cards")
    .select("*")
    .eq("deck_id", deckId)
    .in("oracle_id", oracles);
  if (readError) return { cards: [], error: readError.message };

  const existing = new Map<string, DeckCard>();
  for (const row of (existingRows ?? []) as DeckCard[]) {
    existing.set(`${row.oracle_id.toLowerCase()}:${row.board}`, row);
  }
  const { data: maxRow } = await supabase
    .from("deck_cards")
    .select("sort_order")
    .eq("deck_id", deckId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  let nextSort = typeof maxRow?.sort_order === "number" ? maxRow.sort_order + 1 : 0;

  const rows = batch.map((input) => {
    const board = input.board ?? "main";
    const hit = existing.get(`${input.oracle_id}:${board}`);
    const known = identityOf(input.color_identity);
    if (hit) {
      return {
        deck_id: deckId,
        oracle_id: input.oracle_id,
        scryfall_id: input.scryfall_id || hit.scryfall_id,
        name: input.name || hit.name,
        type_line: input.type_line || hit.type_line,
        mana_cost: input.mana_cost ?? hit.mana_cost,
        cmc: input.cmc ?? hit.cmc,
        quantity: hit.quantity + input.quantity,
        board: hit.board,
        sort_order: hit.sort_order ?? 0,
        color_identity: hit.color_identity ?? known,
      };
    }
    const sort_order = nextSort;
    nextSort += 1;
    return {
      deck_id: deckId,
      oracle_id: input.oracle_id,
      scryfall_id: input.scryfall_id,
      name: input.name,
      type_line: input.type_line ?? "",
      mana_cost: input.mana_cost ?? null,
      cmc: input.cmc ?? null,
      quantity: input.quantity,
      board,
      sort_order,
      color_identity: known,
    };
  });

  const { data, error } = await supabase
    .from("deck_cards")
    .upsert(rows, { onConflict: "deck_id,oracle_id,board" })
    .select("*");
  if (error) return { cards: [], error: error.message };
  await noteDeckEdit(deckId);
  return {
    cards: ((data ?? []) as DeckCard[]).map((card) => ({
      ...card,
      sort_order: card.sort_order ?? 0,
      tag_ids: card.tag_ids ?? [],
    })),
    error: null,
  };
}

/** Replace a deck's cards with this list. Quantities are totals, not additions. */
export async function replaceDeckCards(
  deckId: string,
  inputs: AddDeckCardInput[]
): Promise<{ cards: DeckCard[]; error: string | null }> {
  const grouped = new Map<string, AddDeckCardInput & { quantity: number; oracle_id: string }>();
  for (const input of inputs) {
    const oracleId = (input.oracle_id ?? "").toLowerCase();
    if (!oracleId || oracleId.startsWith("lookup:")) continue;
    const board = input.board ?? "main";
    const key = `${oracleId}:${board}`;
    const hit = grouped.get(key);
    const quantity = input.quantity ?? 1;
    if (hit) hit.quantity += quantity;
    else grouped.set(key, { ...input, oracle_id: oracleId, board, quantity });
  }
  const batch = [...grouped.values()];
  const { data: existingRows, error: readError } = await supabase
    .from("deck_cards")
    .select("id, oracle_id, board, sort_order")
    .eq("deck_id", deckId);
  if (readError) return { cards: [], error: readError.message };
  const existing = new Map<string, { id: string; sort_order: number }>();
  for (const row of existingRows ?? []) {
    existing.set(`${String(row.oracle_id).toLowerCase()}:${row.board}`, {
      id: row.id as string,
      sort_order: typeof row.sort_order === "number" ? row.sort_order : 0,
    });
  }
  let nextSort = 0;
  for (const row of existing.values()) nextSort = Math.max(nextSort, row.sort_order + 1);
  const rows = batch.map((input) => {
    const board = input.board ?? "main";
    const hit = existing.get(`${input.oracle_id}:${board}`);
    const sort_order = hit ? hit.sort_order : nextSort++;
    return {
      deck_id: deckId,
      oracle_id: input.oracle_id,
      scryfall_id: input.scryfall_id,
      name: input.name,
      type_line: input.type_line ?? "",
      mana_cost: input.mana_cost ?? null,
      cmc: input.cmc ?? null,
      quantity: input.quantity,
      board,
      sort_order,
      color_identity: identityOf(input.color_identity),
    };
  });
  const saved = rows.length
    ? await supabase.from("deck_cards").upsert(rows, { onConflict: "deck_id,oracle_id,board" }).select("*")
    : { data: [] as DeckCard[], error: null };
  if (saved.error) return { cards: [], error: saved.error.message };
  const keep = new Set(((saved.data ?? []) as { id: string }[]).map((row) => row.id));
  const drop = (existingRows ?? []).map((row) => row.id as string).filter((rowId) => !keep.has(rowId));
  if (drop.length) {
    const { error: delErr } = await supabase.from("deck_cards").delete().in("id", drop);
    if (delErr) return { cards: [], error: delErr.message };
  }
  await noteDeckEdit(deckId);
  return {
    cards: ((saved.data ?? []) as DeckCard[]).map((card) => ({
      ...card,
      sort_order: card.sort_order ?? 0,
      tag_ids: card.tag_ids ?? [],
    })),
    error: null,
  };
}

export type DeckCardPresence = {
  deck: Deck;
  board: DeckBoard;
  quantity: number;
};

export async function listDecksContainingOracle(
  userId: string,
  oracleId: string
): Promise<{ rows: DeckCardPresence[]; error: string | null }> {
  const oid = oracleId.toLowerCase();
  const { data, error } = await supabase
    .from("deck_cards")
    .select("board, quantity, decks!inner(id, user_id, name, description, format, is_public, created_at, updated_at)")
    .eq("oracle_id", oid)
    .eq("decks.user_id", userId);
  if (error) return { rows: [], error: error.message };
  const rows: DeckCardPresence[] = [];
  for (const r of data ?? []) {
    const raw = (r as { decks: Deck | Deck[] }).decks;
    const deck = Array.isArray(raw) ? raw[0] : raw;
    if (!deck) continue;
    rows.push({
      deck,
      board: (r as { board: DeckBoard }).board,
      quantity: (r as { quantity: number }).quantity ?? 1,
    });
  }
  return { rows, error: null };
}

/** Move a card to another board (merges quantity if same oracle already there). */
export async function setCardBoard(
  card: DeckCard,
  board: DeckBoard
): Promise<{ card: DeckCard | null; removedId: string | null; error: string | null }> {
  if (card.board === board) {
    return { card, removedId: null, error: null };
  }

  const { data: existing } = await supabase
    .from("deck_cards")
    .select("*")
    .eq("deck_id", card.deck_id)
    .eq("oracle_id", card.oracle_id)
    .eq("board", board)
    .maybeSingle();

  if (existing && existing.id !== card.id) {
    // Merge into existing row on target board, delete source
    const { data, error } = await supabase
      .from("deck_cards")
      .update({
        quantity: (existing.quantity as number) + card.quantity,
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) return { card: null, removedId: null, error: error.message };
    const { error: delErr } = await supabase
      .from("deck_cards")
      .delete()
      .eq("id", card.id);
    if (delErr) return { card: null, removedId: null, error: delErr.message };
    await noteDeckEdit(card.deck_id);
    return {
      card: {
        ...(data as DeckCard),
        sort_order: (data as DeckCard).sort_order ?? 0,
        tag_ids: card.tag_ids ?? [],
      },
      removedId: card.id,
      error: null,
    };
  }

  // Append to end of target board
  const { data: maxRow } = await supabase
    .from("deck_cards")
    .select("sort_order")
    .eq("deck_id", card.deck_id)
    .eq("board", board)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextSort =
    typeof maxRow?.sort_order === "number" ? maxRow.sort_order + 1 : 0;

  const { data, error } = await supabase
    .from("deck_cards")
    .update({ board, sort_order: nextSort })
    .eq("id", card.id)
    .select("*")
    .single();
  if (error) return { card: null, removedId: null, error: error.message };
  await noteDeckEdit(card.deck_id);
  return {
    card: {
      ...(data as DeckCard),
      sort_order: nextSort,
      tag_ids: card.tag_ids ?? [],
    },
    removedId: null,
    error: null,
  };
}

/** Persist a new sort order for cards on a board (ids in desired order). */
export async function reorderBoardCards(
  orderedIds: string[]
): Promise<{ error: string | null }> {
  // Sequential updates keep RLS simple; boards are rarely huge
  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await supabase
      .from("deck_cards")
      .update({ sort_order: i })
      .eq("id", orderedIds[i]);
    if (error) return { error: error.message };
  }
  return { error: null };
}

/**
 * Stack dragged onto target when they share the same oracle identity on a board.
 * Merges quantity into target and deletes the dragged row.
 */
export async function stackDeckCards(
  target: DeckCard,
  dragged: DeckCard
): Promise<{ card: DeckCard | null; error: string | null }> {
  if (target.id === dragged.id) {
    return { card: target, error: null };
  }
  if (
    target.oracle_id.toLowerCase() !== dragged.oracle_id.toLowerCase() ||
    target.board !== dragged.board
  ) {
    return { card: null, error: "Can only stack the same card (oracle) on the same board." };
  }
  const { data, error } = await supabase
    .from("deck_cards")
    .update({ quantity: target.quantity + dragged.quantity })
    .eq("id", target.id)
    .select("*")
    .single();
  if (error) return { card: null, error: error.message };
  const { error: delErr } = await supabase
    .from("deck_cards")
    .delete()
    .eq("id", dragged.id);
  if (delErr) return { card: null, error: delErr.message };
  await noteDeckEdit(target.deck_id);
  return {
    card: {
      ...(data as DeckCard),
      sort_order: (data as DeckCard).sort_order ?? target.sort_order,
      tag_ids: target.tag_ids ?? [],
    },
    error: null,
  };
}

export async function setCardQuantity(
  cardId: string,
  quantity: number
): Promise<{ error: string | null }> {
  const { data: row } = await supabase.from("deck_cards").select("deck_id").eq("id", cardId).maybeSingle();
  if (quantity <= 0) {
    const { error } = await supabase.from("deck_cards").delete().eq("id", cardId);
    if (!error && row?.deck_id) await noteDeckEdit(row.deck_id as string);
    return { error: error?.message ?? null };
  }
  const { error } = await supabase.from("deck_cards").update({ quantity }).eq("id", cardId);
  if (!error && row?.deck_id) await noteDeckEdit(row.deck_id as string);
  return { error: error?.message ?? null };
}

export async function removeCardFromDeck(
  cardId: string
): Promise<{ error: string | null }> {
  const { data: row } = await supabase.from("deck_cards").select("deck_id").eq("id", cardId).maybeSingle();
  const { error } = await supabase.from("deck_cards").delete().eq("id", cardId);
  if (!error && row?.deck_id) await noteDeckEdit(row.deck_id as string);
  return { error: error?.message ?? null };
}

export async function createDeckTag(
  deckId: string,
  name: string,
  color = "#888888"
): Promise<{ tag: DeckTag | null; error: string | null }> {
  const n = name.trim();
  if (!n) return { tag: null, error: "Tag name required." };
  const { data, error } = await supabase
    .from("deck_tags")
    .insert({ deck_id: deckId, name: n, color })
    .select("*")
    .single();
  if (error) return { tag: null, error: error.message };
  return { tag: data as DeckTag, error: null };
}

export async function renameDeckTag(
  tagId: string,
  name: string
): Promise<{ error: string | null }> {
  const n = name.trim();
  if (!n) return { error: "Tag name required." };
  const { error } = await supabase.from("deck_tags").update({ name: n }).eq("id", tagId);
  return { error: error?.message ?? null };
}

export async function deleteDeckTag(
  tagId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("deck_tags").delete().eq("id", tagId);
  return { error: error?.message ?? null };
}

export async function setCardTag(
  deckCardId: string,
  tagId: string,
  enabled: boolean
): Promise<{ error: string | null }> {
  if (enabled) {
    const { error } = await supabase
      .from("deck_card_tags")
      .upsert({ deck_card_id: deckCardId, tag_id: tagId });
    return { error: error?.message ?? null };
  }
  const { error } = await supabase
    .from("deck_card_tags")
    .delete()
    .eq("deck_card_id", deckCardId)
    .eq("tag_id", tagId);
  return { error: error?.message ?? null };
}
