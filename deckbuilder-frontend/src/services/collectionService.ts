import { supabase } from "../lib/supabaseClient";
import { allRows } from "../lib/allRows";
import type { Collection, CollectionInput } from "../types/collection";

export async function listMyCollections(
  userId: string
): Promise<{ collections: Collection[]; error: string | null }> {
  const { data, error } = await supabase
    .from("collections")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) return { collections: [], error: error.message };
  return { collections: (data ?? []) as Collection[], error: null };
}

async function clearOtherDefaults(userId: string, keepId?: string) {
  let query = supabase
    .from("collections")
    .update({ is_default: false })
    .eq("user_id", userId)
    .eq("is_default", true);
  if (keepId) query = query.neq("id", keepId);
  await query;
}

export async function createCollection(
  userId: string,
  input: CollectionInput
): Promise<{ collection: Collection | null; error: string | null }> {
  const name = input.name.trim();
  if (!name) return { collection: null, error: "Collection name is required." };
  if (input.is_default) await clearOtherDefaults(userId);
  const { data, error } = await supabase
    .from("collections")
    .insert({
      user_id: userId,
      name,
      ownership: input.ownership,
      print_specific: input.print_specific,
      quantity_counters: input.quantity_counters,
      is_public: input.is_public,
      is_default: input.is_default,
    })
    .select("*")
    .single();
  if (error) return { collection: null, error: error.message };
  return { collection: data as Collection, error: null };
}

export async function updateCollection(
  userId: string,
  id: string,
  input: CollectionInput
): Promise<{ collection: Collection | null; error: string | null }> {
  const name = input.name.trim();
  if (!name) return { collection: null, error: "Collection name is required." };
  if (input.is_default) await clearOtherDefaults(userId, id);
  const { data, error } = await supabase
    .from("collections")
    .update({
      name,
      ownership: input.ownership,
      print_specific: input.print_specific,
      quantity_counters: input.quantity_counters,
      is_public: input.is_public,
      is_default: input.is_default,
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) return { collection: null, error: error.message };
  return { collection: data as Collection, error: null };
}

export async function deleteCollection(
  userId: string,
  id: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("collections")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  return { error: error?.message ?? null };
}

const STARTERS: CollectionInput[] = [
  {
    name: "Liked Cards",
    ownership: "na",
    print_specific: false,
    quantity_counters: false,
    is_public: false,
    is_default: true,
  },
  {
    name: "My Physical Collection",
    ownership: "physical",
    print_specific: true,
    quantity_counters: true,
    is_public: false,
    is_default: false,
  },
];

export async function ensureStarterCollections(userId: string): Promise<{ collections: Collection[]; error: string | null }> {
  const have = await listMyCollections(userId);
  // A failed read also comes back empty, and must not add the starters a second time.
  if (have.error || have.collections.length) return have;
  for (const starter of STARTERS) {
    await createCollection(userId, starter);
  }
  return listMyCollections(userId);
}

export type CollectionCard = {
  id: string;
  collection_id: string;
  oracle_id: string;
  scryfall_id: string | null;
  identity: string;
  name: string;
  image_url: string | null;
  quantity: number;
};

function identityFor(collection: Collection, card: { oracle_id?: string | null; id: string }) {
  const oracle = card.oracle_id || card.id;
  return collection.print_specific ? card.id : oracle;
}

export async function listCollectionCards(collectionId: string): Promise<{ cards: CollectionCard[]; error: string | null }> {
  const { rows, error } = await allRows<CollectionCard>((from, to) =>
    supabase.from("collection_cards").select("*").eq("collection_id", collectionId).order("name").order("id").range(from, to)
  );
  return { cards: rows, error };
}

type CollectedCard = {
  id: string;
  oracle_id?: string | null;
  name: string;
  image_uris?: { normal?: string | null } | null;
  card_faces?: { image_uris?: { normal?: string | null } | null }[] | null;
};

/** Changes how many of a card a collection holds, from what it holds now. */
async function changeInCollection(
  collection: Collection,
  card: Omit<CollectedCard, "name"> & { name?: string },
  next: (held: number) => number
): Promise<{ quantity: number; error: string | null }> {
  const identity = identityFor(collection, card);
  const { data: found, error: readError } = await supabase
    .from("collection_cards")
    .select("*")
    .eq("collection_id", collection.id)
    .in("identity", [...new Set([identity, card.id, card.oracle_id || card.id])]);
  if (readError) return { quantity: 0, error: readError.message };
  const rows = (found ?? []) as CollectionCard[];
  // A card saved before "Print specific" was switched is filed the other way. It can still be taken out.
  const row = rows.find((item) => item.identity === identity) ?? (next(1) < 1 ? rows[0] : undefined);
  const held = row ? (row.quantity ?? 1) : 0;
  const wanted = Math.max(0, Math.floor(next(held)));
  const quantity = collection.quantity_counters ? wanted : Math.min(1, wanted);
  if (quantity === held) return { quantity, error: null };
  const table = supabase.from("collection_cards");
  const { error } = !row
    ? await table.insert({
        collection_id: collection.id,
        oracle_id: card.oracle_id || card.id,
        scryfall_id: card.id,
        identity,
        name: card.name ?? "",
        image_url: card.image_uris?.normal || card.card_faces?.[0]?.image_uris?.normal || null,
        quantity,
      })
    : quantity
      ? await table.update({ quantity }).eq("id", row.id)
      : await table.delete().eq("id", row.id);
  return { quantity: error ? held : quantity, error: error?.message ?? null };
}

export function addCardToCollection(collection: Collection, card: CollectedCard, copies = 1) {
  return changeInCollection(collection, card, (held) => held + copies);
}

/** Without quantity counters this takes the card out whole. */
export function removeCardFromCollection(collection: Collection, card: { id: string; oracle_id?: string | null }, copies = 1) {
  return changeInCollection(collection, card, (held) => (collection.quantity_counters ? held - copies : 0));
}

export type CollectionPresence = {
  collection: Collection;
  quantity: number;
  identity: string;
};

/** Collections owned by the user that contain this card (oracle or printing). */
export async function listCollectionsContainingCard(
  userId: string,
  card: { id: string; oracle_id?: string | null }
): Promise<{ rows: CollectionPresence[]; error: string | null }> {
  const { collections, error: listErr } = await listMyCollections(userId);
  if (listErr) return { rows: [], error: listErr };
  if (!collections.length) return { rows: [], error: null };
  const oracle = (card.oracle_id || card.id).toLowerCase();
  const printing = card.id.toLowerCase();
  const { data, error } = await supabase
    .from("collection_cards")
    .select("collection_id, identity, quantity")
    .in(
      "collection_id",
      collections.map((c) => c.id)
    )
    .or(`identity.eq.${oracle},identity.eq.${printing}`);
  if (error) return { rows: [], error: error.message };
  const byId = new Map(collections.map((c) => [c.id, c]));
  const rows: CollectionPresence[] = [];
  for (const row of data ?? []) {
    const collection = byId.get((row as { collection_id: string }).collection_id);
    if (!collection) continue;
    rows.push({
      collection,
      quantity: (row as { quantity: number }).quantity ?? 1,
      identity: (row as { identity: string }).identity,
    });
  }
  return { rows, error: null };
}
