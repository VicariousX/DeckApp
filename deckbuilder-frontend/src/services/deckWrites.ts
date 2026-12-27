import { supabase } from "../lib/supabaseClient";
import type { DeckWrite } from "../lib/deck/deckState";

/**
 * How a write ended.
 * - `retry`: the server could not be reached or was busy. The write may or may not have landed.
 * - `conflict`: the deck on the server is not what we thought it was.
 * - `refused`: the server will not take this write.
 */
export type WriteResult =
  | { status: "saved" }
  | { status: "retry" | "conflict" | "refused"; message: string };

const SAVED: WriteResult = { status: "saved" };
const TIMEOUT_MS = 20_000;
const CHUNK = 100;

type Reply = { data?: unknown; error: { message: string; code?: string } | null; status: number };

function resultOf({ error, status }: Reply): WriteResult {
  if (!error) return SAVED;
  const message = error.message;
  if (error.code === "23505" || error.code === "23503") return { status: "conflict", message };
  if (status === 0 || status === 401 || status === 408 || status === 429 || status >= 500) {
    return { status: "retry", message };
  }
  return { status: "refused", message };
}

function timeout() {
  return AbortSignal.timeout(TIMEOUT_MS);
}

async function inChunks<T>(items: T[], run: (chunk: T[]) => PromiseLike<Reply>): Promise<WriteResult> {
  for (let i = 0; i < items.length; i += CHUNK) {
    const result = resultOf(await run(items.slice(i, i + CHUNK)));
    if (result.status !== "saved") return result;
  }
  return SAVED;
}

/** Updates that match no row mean the row was deleted somewhere else. */
async function updateOne(table: "deck_cards" | "deck_tags", id: string, patch: object): Promise<WriteResult> {
  const reply = await supabase.from(table).update(patch).eq("id", id).select("id").abortSignal(timeout());
  const result = resultOf(reply);
  if (result.status === "saved" && !reply.data?.length) {
    return { status: "conflict", message: "It is no longer in this deck." };
  }
  return result;
}

/** Send one write. Each can be sent twice without changing the outcome, so a retry is always safe. */
export async function sendDeckWrite(deckId: string, write: DeckWrite): Promise<WriteResult> {
  switch (write.kind) {
    case "deleteTags":
      return inChunks(write.ids, (ids) => supabase.from("deck_tags").delete().in("id", ids).abortSignal(timeout()));
    case "renameTag":
      return updateOne("deck_tags", write.id, { name: write.name });
    case "insertTags":
      return inChunks(write.tags, (tags) =>
        supabase
          .from("deck_tags")
          .upsert(tags.map(({ id, name, color }) => ({ id, deck_id: deckId, name, color })), { onConflict: "id" })
          .abortSignal(timeout())
      );
    case "updateCard":
      return updateOne("deck_cards", write.id, write.patch);
    case "deleteCards":
      return inChunks(write.ids, (ids) => supabase.from("deck_cards").delete().in("id", ids).abortSignal(timeout()));
    case "insertCards":
      return inChunks(write.cards, (cards) =>
        supabase
          .from("deck_cards")
          .upsert(
            cards.map((card) => ({
              id: card.id,
              deck_id: deckId,
              oracle_id: card.oracle_id,
              scryfall_id: card.scryfall_id,
              name: card.name,
              type_line: card.type_line,
              mana_cost: card.mana_cost,
              cmc: card.cmc,
              quantity: card.quantity,
              board: card.board,
              sort_order: card.sort_order,
              notes: card.notes,
              color_identity: card.color_identity ?? null,
            })),
            { onConflict: "id" }
          )
          .abortSignal(timeout())
      );
    case "unlinkTag":
      return inChunks(write.cardIds, (ids) =>
        supabase.from("deck_card_tags").delete().eq("tag_id", write.tagId).in("deck_card_id", ids).abortSignal(timeout())
      );
    case "linkTags":
      return inChunks(write.links, (links) =>
        supabase.from("deck_card_tags").upsert(links, { onConflict: "deck_card_id,tag_id" }).abortSignal(timeout())
      );
  }
}
