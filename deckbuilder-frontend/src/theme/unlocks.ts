import type { User } from "@supabase/supabase-js";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { supabase } from "../lib/supabaseClient";
import { ensureProfile } from "../services/socialService";
import { getDisplayName } from "../auth/userDisplay";
import { isAppTheme, OPEN_THEMES, THEME_IDS, type AppThemeId } from "./themes";

function cleaned(ids: unknown): AppThemeId[] {
  const list = Array.isArray(ids) ? ids : [];
  return [...new Set(list.filter((id): id is AppThemeId => typeof id === "string" && isAppTheme(id)))];
}

async function writeUnlocks(userId: string, displayName: string, ids: AppThemeId[]) {
  await ensureProfile(userId, displayName);
  const { error } = await supabase.from("profiles").update({ unlocked_themes: ids }).eq("id", userId);
  return error;
}

/**
 * Themes with no mana color are always unlocked. The rest come from completed decks. VicariousX is granted the full catalog.
 * Null means the account could not be read, which says nothing about what is unlocked.
 */
export async function syncUnlockedThemes(user: User | null | undefined): Promise<AppThemeId[] | null> {
  if (!user) return OPEN_THEMES;
  if (isProxyAdmin(user)) {
    await writeUnlocks(user.id, getDisplayName(user), THEME_IDS);
    return THEME_IDS;
  }
  const { data, error } = await supabase.from("profiles").select("unlocked_themes").eq("id", user.id).maybeSingle();
  if (error) return null;
  const next = [...new Set([...OPEN_THEMES, ...cleaned(data?.unlocked_themes)])];
  const stored = cleaned(data?.unlocked_themes);
  if (stored.length !== next.length || stored.some((id) => !next.includes(id))) {
    await writeUnlocks(user.id, getDisplayName(user), next);
  }
  return next;
}

/** Adds themes to the account. Null means they were not saved. */
export async function grantThemes(user: User, ids: AppThemeId[]): Promise<AppThemeId[] | null> {
  const have = await syncUnlockedThemes(user);
  if (!have) return null;
  const next = [...new Set([...have, ...ids])];
  if (next.length === have.length) return have;
  const error = await writeUnlocks(user.id, getDisplayName(user), next);
  return error ? null : next;
}
