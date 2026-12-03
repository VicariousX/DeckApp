import { supabase } from "../lib/supabaseClient";
import type { DeckTag } from "../types/deck";

export type ProfileTag = {
  id: string;
  user_id: string;
  name: string;
  color: string;
  created_at: string;
};

function missingCatalog(message: string) {
  return /profile_tags|profile_tag_id/i.test(message);
}

export async function listProfileTags(
  userId: string
): Promise<{ tags: ProfileTag[]; error: string | null }> {
  const { data, error } = await supabase
    .from("profile_tags")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true });
  if (error) {
    return {
      tags: [],
      error: missingCatalog(error.message)
        ? "Profile tags are not on the database yet."
        : error.message,
    };
  }
  return { tags: (data ?? []) as ProfileTag[], error: null };
}

/** Copy the player's profile tags onto one deck. Local deck tags are left alone. */
export async function ensureProfileTags(
  deckId: string,
  userId: string
): Promise<DeckTag[] | null> {
  const globals = await supabase
    .from("profile_tags")
    .select("*")
    .eq("user_id", userId);
  if (globals.error) return null;

  const existing = await supabase.from("deck_tags").select("*").eq("deck_id", deckId);
  if (existing.error) return null;

  const rows = (existing.data ?? []) as DeckTag[];
  for (const tag of (globals.data ?? []) as ProfileTag[]) {
    const linked = rows.find((row) => row.profile_tag_id === tag.id);
    if (linked) {
      if (linked.name !== tag.name || linked.color !== tag.color) {
        await supabase
          .from("deck_tags")
          .update({ name: tag.name, color: tag.color })
          .eq("id", linked.id);
        linked.name = tag.name;
        linked.color = tag.color;
      }
      continue;
    }
    const sameName = rows.find((row) => row.name.toLowerCase() === tag.name.toLowerCase());
    if (sameName) {
      if (!sameName.profile_tag_id) {
        await supabase
          .from("deck_tags")
          .update({ profile_tag_id: tag.id, color: tag.color })
          .eq("id", sameName.id);
        sameName.profile_tag_id = tag.id;
      }
      continue;
    }
    const inserted = await supabase
      .from("deck_tags")
      .insert({
        deck_id: deckId,
        name: tag.name,
        color: tag.color,
        profile_tag_id: tag.id,
      })
      .select("*")
      .single();
    if (inserted.data) rows.push(inserted.data as DeckTag);
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

async function copyOntoDecks(userId: string) {
  const { data } = await supabase.from("decks").select("id").eq("user_id", userId);
  for (const deck of data ?? []) {
    await ensureProfileTags(deck.id as string, userId);
  }
}

export async function createProfileTag(
  userId: string,
  name: string
): Promise<{ tag: ProfileTag | null; error: string | null }> {
  const next = name.trim();
  if (!next) return { tag: null, error: "Tag name required." };
  const { data, error } = await supabase
    .from("profile_tags")
    .insert({ user_id: userId, name: next })
    .select("*")
    .single();
  if (error) {
    return {
      tag: null,
      error: missingCatalog(error.message)
        ? "Profile tags are not on the database yet."
        : error.message,
    };
  }
  await copyOntoDecks(userId);
  return { tag: data as ProfileTag, error: null };
}

export async function renameProfileTag(
  tagId: string,
  name: string
): Promise<{ error: string | null }> {
  const next = name.trim();
  if (!next) return { error: "Tag name required." };
  const { error } = await supabase.from("profile_tags").update({ name: next }).eq("id", tagId);
  if (error) return { error: error.message };
  await supabase.from("deck_tags").update({ name: next }).eq("profile_tag_id", tagId);
  return { error: null };
}

export async function deleteProfileTag(tagId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from("profile_tags").delete().eq("id", tagId);
  return { error: error?.message ?? null };
}
