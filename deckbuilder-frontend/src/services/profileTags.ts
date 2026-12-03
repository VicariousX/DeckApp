import { supabase } from "../lib/supabaseClient";
import type { DeckCard, DeckTag } from "../types/deck";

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

export async function importDrawerNames(
  userId: string
): Promise<{ tags: ProfileTag[]; error: string | null }> {
  const [{ data, error }, listed] = await Promise.all([
    supabase.from("drawers").select("name").eq("user_id", userId),
    listProfileTags(userId),
  ]);
  if (error) return { tags: [], error: error.message };
  if (listed.error) return { tags: [], error: listed.error };
  const have = new Set(listed.tags.map((tag) => tag.name.toLowerCase()));
  const missing = [...new Set(
    (data ?? [])
      .map((row) => String((row as { name: string }).name ?? "").trim())
      .filter((name) => name && !have.has(name.toLowerCase()))
  )];
  if (missing.length === 0) return { tags: listed.tags, error: null };
  const inserted = await supabase
    .from("profile_tags")
    .insert(missing.map((name) => ({ user_id: userId, name })))
    .select("*");
  if (inserted.error) return { tags: listed.tags, error: inserted.error.message };
  const created = (inserted.data ?? []) as ProfileTag[];
  return {
    tags: [...listed.tags, ...created].sort((a, b) => a.name.localeCompare(b.name)),
    error: null,
  };
}

/** If a deck card sits in a drawer whose name matches a profile tag, assign that tag. */
export async function applyDrawerNameTags(
  userId: string,
  cards: DeckCard[],
  tags: DeckTag[]
): Promise<Map<string, string[]> | null> {
  const linked = tags.filter((tag) => tag.profile_tag_id);
  if (linked.length === 0 || cards.length === 0) return null;
  const { data: drawers, error } = await supabase
    .from("drawers")
    .select("id, name")
    .eq("user_id", userId);
  if (error || !drawers?.length) return null;
  const tagByName = new Map(linked.map((tag) => [tag.name.toLowerCase(), tag.id]));
  const drawerToTag = new Map<string, string>();
  for (const drawer of drawers as { id: string; name: string }[]) {
    const tagId = tagByName.get(drawer.name.trim().toLowerCase());
    if (tagId) drawerToTag.set(drawer.id, tagId);
  }
  if (drawerToTag.size === 0) return null;
  const oracles = [...new Set(cards.map((card) => card.oracle_id.toLowerCase()))];
  const { data: members, error: memberErr } = await supabase
    .from("drawer_cards")
    .select("drawer_id, oracle_id")
    .in("drawer_id", [...drawerToTag.keys()])
    .in("oracle_id", oracles);
  if (memberErr || !members?.length) return null;
  const byOracle = new Map<string, DeckCard[]>();
  for (const card of cards) {
    const key = card.oracle_id.toLowerCase();
    const list = byOracle.get(key) ?? [];
    list.push(card);
    byOracle.set(key, list);
  }
  const next = new Map<string, string[]>();
  const rows: { deck_card_id: string; tag_id: string }[] = [];
  for (const member of members as { drawer_id: string; oracle_id: string }[]) {
    const tagId = drawerToTag.get(member.drawer_id);
    if (!tagId) continue;
    for (const card of byOracle.get(member.oracle_id.toLowerCase()) ?? []) {
      const current = next.get(card.id) ?? [...(card.tag_ids ?? [])];
      if (current.includes(tagId)) continue;
      current.push(tagId);
      next.set(card.id, current);
      rows.push({ deck_card_id: card.id, tag_id: tagId });
    }
  }
  if (rows.length === 0) return null;
  const { error: writeErr } = await supabase.from("deck_card_tags").upsert(rows);
  if (writeErr) return null;
  return next;
}
