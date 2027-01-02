import { supabase } from "../lib/supabaseClient";

/**
 * One column of the signed-in person's preferences row.
 * A failed read is reported as an error, never as an empty value, because
 * callers that mistake one for the other save the empty value over real data.
 */
export type PrefRead = { ok: true; value: unknown } | { ok: false; error: string };

export async function readPref(userId: string, column: string): Promise<PrefRead> {
  try {
    const { data, error } = await supabase.from("user_prefs").select(column).eq("user_id", userId).maybeSingle();
    if (error) return { ok: false, error: error.message };
    return { ok: true, value: (data as Record<string, unknown> | null)?.[column] ?? null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not reach your account." };
  }
}

const turns = new Map<string, Promise<unknown>>();

/**
 * Runs jobs that read a column and write it back one at a time. Two screens that share a column
 * would otherwise both read the old value, and the second write would drop the first one's change.
 */
export function prefTurn<T>(userId: string, column: string, job: () => Promise<T>): Promise<T> {
  const key = `${userId}/${column}`;
  const run = (turns.get(key) ?? Promise.resolve()).then(job);
  turns.set(key, run.catch(() => undefined));
  return run;
}

/** Creates the row if it is missing and leaves the other columns alone. */
export async function writePref(userId: string, column: string, value: unknown): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase
      .from("user_prefs")
      .upsert({ user_id: userId, [column]: value, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    return { error: error?.message ?? null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not reach your account." };
  }
}
