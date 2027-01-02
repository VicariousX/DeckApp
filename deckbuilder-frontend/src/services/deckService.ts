import { noteNewCard } from "./newCards";
import { rowsForIds } from "../lib/allRows";
import { supabase } from "../lib/supabaseClient";
import { normalizeColorIdentity, type ColorLetter } from "../lib/cards/cardSort";
import { fetchCollectionByIds } from "../lib/scryfallApi";
import { newTag, type DeckWrite } from "../lib/deck/deckState";
import { sendDeckWrite } from "./deckWrites";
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
  const failed = await fillCopy(created.deck.id, detail);
  if (failed) {
    // Half a deck would look finished, so none is left behind.
    await supabase.from("decks").delete().eq("id", created.deck.id);
    return { deck: null, error: `Could not copy the deck: ${failed}` };
  }
  await noteDeckEdit(created.deck.id);
  return created;
}

/** Puts a deck's cards and tags in a new deck. Returns what went wrong, or null. */
async function fillCopy(deckId: string, source: DeckDetail): Promise<string | null> {
  // The new deck already has the player's profile tags.
  const { data: have, error } = await supabase.from("deck_tags").select("*").eq("deck_id", deckId);
  if (error) return error.message;
  const byName = new Map(((have ?? []) as DeckTag[]).map((tag) => [tag.name.toLowerCase(), tag.id]));
  const tags: DeckTag[] = [];
  const tagIds = new Map<string, string>();
  for (const tag of source.tags) {
    const name = tag.name.toLowerCase();
    if (!byName.has(name)) {
      const copy: DeckTag = { ...newTag(deckId, tag.name), color: tag.color };
      tags.push(copy);
      byName.set(name, copy.id);
    }
    tagIds.set(tag.id, byName.get(name)!);
  }
  const ids = new Map(source.cards.map((card) => [card.id, crypto.randomUUID()]));
  const cards = source.cards.map((card) => ({ ...card, id: ids.get(card.id)!, deck_id: deckId }));
  const links = source.cards.flatMap((card) =>
    [...new Set((card.tag_ids ?? []).flatMap((id) => tagIds.get(id) ?? []))].map((tag_id) => ({ deck_card_id: ids.get(card.id)!, tag_id }))
  );
  const writes: DeckWrite[] = [
    { kind: "insertTags", tags },
    { kind: "insertCards", cards },
    { kind: "linkTags", links },
  ];
  for (const write of writes) {
    const result = await sendDeckWrite(deckId, write);
    if (result.status !== "saved") return result.message;
  }
  return null;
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

export type DeckCover = { name: string; scryfallId: string; oracleId: string };

/** Commander printings for a library page. One query, not every card. */
export async function listCommandersForDecks(
  deckIds: string[]
): Promise<Record<string, DeckCover[]>> {
  const out: Record<string, DeckCover[]> = {};
  if (deckIds.length === 0) return out;
  const { data, error } = await supabase
    .from("deck_cards")
    .select("deck_id, name, scryfall_id, oracle_id, sort_order")
    .eq("board", "commander")
    .in("deck_id", deckIds)
    .order("sort_order", { ascending: true });
  if (error || !data) return out;
  for (const row of data) {
    const id = row.deck_id as string;
    const list = out[id] ?? [];
    list.push({ name: row.name as string, scryfallId: row.scryfall_id as string, oracleId: row.oracle_id as string });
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
export async function noteDeckEdit(deckId: string) {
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

type DeckSaves = {
  /** Resolves once the edits made on the deck page have been sent. */
  settled: (deckId: string) => Promise<void>;
  /** Another screen has written to this deck. */
  changedElsewhere: (deckId: string) => void;
  forget: (deckId: string) => void;
  /** The deck page is showing this deck. */
  onScreen: (deckId: string) => boolean;
};

let deckSaves: DeckSaves | null = null;
const SETTLE_LIMIT_MS = 4000;

/** Lets the deck page's save queue hear about reads and writes made by other screens. */
export function registerDeckSaves(saves: DeckSaves) {
  deckSaves = saves;
}

/** Wait for the deck page's unsent edits, but never hold a screen up for long. */
async function settleDeck(deckId: string) {
  if (!deckSaves) return;
  await Promise.race([
    deckSaves.settled(deckId),
    new Promise<void>((resolve) => setTimeout(resolve, SETTLE_LIMIT_MS)),
  ]);
}

export function forgetDeckDetail(deckId: string) {
  deckSaves?.forget(deckId);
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

/** The saved deck, including any edit the deck page is still sending. */
export async function fetchDeckDetail(deckId: string) {
  await settleDeck(deckId);
  const result = await readDeckDetail(deckId);
  if (result.detail) rememberDeckDetail(result.detail);
  return result;
}

/** Pass `retry: false` to hear about a lost connection at once instead of after several tries. */
export async function readDeckDetail(
  deckId: string,
  { retry = true } = {}
): Promise<{ detail: DeckDetail | null; error: string | null }> {
  const { data: deck, error: deckErr } = await supabase
    .from("decks")
    .select("*")
    .eq("id", deckId)
    .retry(retry)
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
  const { rows: tagLinks, error: linkErr } = await rowsForIds<{ deck_card_id: string; tag_id: string }>(cardIds, (ids, from, to) =>
    supabase
      .from("deck_card_tags")
      .select("deck_card_id, tag_id")
      .in("deck_card_id", ids)
      .order("deck_card_id")
      .order("tag_id")
      .range(from, to)
      .retry(retry)
  );
  if (linkErr) return { detail: null, error: linkErr };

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
  return { detail, error: null };
}

/** Add a card from a screen other than the deck page, which has its own save queue. */
export async function addCardToDeck(
  deckId: string,
  input: AddDeckCardInput
): Promise<{ card: DeckCard | null; error: string | null }> {
  await settleDeck(deckId);
  const result = await insertOrRaise(deckId, input);
  if (result.card) deckSaves?.changedElsewhere(deckId);
  return result;
}

async function insertOrRaise(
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

const TAKE_ORDER: DeckBoard[] = ["maybe", "side", "main", "commander"];

/** Take copies out of a deck from a screen other than the deck page: first from the board given, then the maybeboard. */
export async function takeCardFromDeck(
  deckId: string,
  oracleId: string,
  { board, copies = 1 }: { board?: DeckBoard; copies?: number } = {}
): Promise<{ error: string | null }> {
  await settleDeck(deckId);
  const { data, error } = await supabase
    .from("deck_cards")
    .select("id, name, board, quantity")
    .eq("deck_id", deckId)
    .eq("oracle_id", oracleId.toLowerCase());
  if (error) return { error: error.message };
  const rank = (row: { board: DeckBoard }) => (row.board === board ? -1 : TAKE_ORDER.indexOf(row.board));
  const rows = (data ?? []) as Pick<DeckCard, "id" | "name" | "board" | "quantity">[];
  let left = copies;
  for (const row of rows.sort((a, b) => rank(a) - rank(b))) {
    if (left <= 0) break;
    const taken = Math.min(left, row.quantity);
    const result = await setCardQuantity(row.id, row.quantity - taken);
    if (result.error) return result;
    left -= taken;
    void noteNewCard(deckId, { oracle: oracleId, board: row.board, name: row.name, quantity: -taken });
  }
  return { error: null };
}

/** Add a card from a page that isn't the deck, so the deck can point it out when it is next opened. */
export async function addCardFromElsewhere(deckId: string, input: AddDeckCardInput) {
  const result = await addCardToDeck(deckId, input);
  if (result.card && !deckSaves?.onScreen(deckId)) {
    void noteNewCard(deckId, {
      oracle: result.card.oracle_id,
      board: result.card.board,
      name: result.card.name,
      quantity: input.quantity ?? 1,
    });
  }
  return result;
}

/** Set a card's quantity from a screen other than the deck page. Zero removes it. */
export async function setCardQuantity(
  cardId: string,
  quantity: number
): Promise<{ error: string | null }> {
  const { data: row } = await supabase.from("deck_cards").select("deck_id").eq("id", cardId).maybeSingle();
  const deckId = row?.deck_id as string | undefined;
  if (deckId) await settleDeck(deckId);
  const { error } =
    quantity <= 0
      ? await supabase.from("deck_cards").delete().eq("id", cardId)
      : await supabase.from("deck_cards").update({ quantity }).eq("id", cardId);
  if (!error && deckId) {
    await noteDeckEdit(deckId);
    deckSaves?.changedElsewhere(deckId);
  }
  return { error: error?.message ?? null };
}
