import { supabase } from "../lib/supabaseClient";
import type { Agency } from "../lib/mechanics/catalog";

export type MarkStatus =
  | "proposed"
  | "accepted"
  | "flagged"
  | "locked"
  | "rejected";

export type MechanicMark = {
  id: string;
  oracle_id: string;
  mechanic_id: string;
  relation: Agency;
  status: MarkStatus;
  proposed_by: string | null;
  locked_by: string | null;
  endorse_count: number;
  flag_count: number;
};

const listeners = new Set<() => void>();

/** Told whenever a mark or a vote was saved from this page. */
export function onMarksChanged(heard: () => void): () => void {
  listeners.add(heard);
  return () => void listeners.delete(heard);
}

export function marksSaved() {
  listeners.forEach((tell) => tell());
}

function saved(error: { message: string } | null): { error: string | null } {
  if (!error) marksSaved();
  return { error: error?.message ?? null };
}

const VISIBLE: MarkStatus[] = ["proposed", "accepted", "locked", "flagged"];

export async function isCurrentUserAdmin(userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("user_prefs")
    .select("is_admin")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean((data as { is_admin?: boolean } | null)?.is_admin);
}

export async function listMarksForOracle(
  oracleId: string
): Promise<{ marks: MechanicMark[]; error: string | null }> {
  return listMarksForOracles([oracleId]);
}

export async function listMarksForOracles(
  oracleIds: string[]
): Promise<{ marks: MechanicMark[]; error: string | null }> {
  const marks: MechanicMark[] = [];
  for (let from = 0; from < oracleIds.length; from += MARK_CHUNK) {
    const page = await marksForChunk(oracleIds.slice(from, from + MARK_CHUNK));
    if (page.error) return page;
    marks.push(...page.marks);
  }
  return { marks, error: null };
}

/** Keeps the request address short, and the answer under the 1,000 rows Supabase returns at once. */
const MARK_CHUNK = 40;

async function marksForChunk(oracleIds: string[]): Promise<{ marks: MechanicMark[]; error: string | null }> {
  const { data, error } = await supabase
    .from("card_mechanic_marks")
    .select(
      "id, oracle_id, mechanic_id, relation, status, proposed_by, locked_by, endorse_count, flag_count"
    )
    .in("oracle_id", oracleIds)
    .in("status", VISIBLE)
    .order("updated_at", { ascending: false });
  if (error) return { marks: [], error: error.message };
  return { marks: (data ?? []) as MechanicMark[], error: null };
}

/** Who a mark is about, by card and mark. Marks work without it, so nothing here is an error. */
export type MarkScopes = Map<string, { gives?: "itself"; watches?: string }>;
export const scopeKey = (oracleId: string, mechanicId: string) => `${oracleId.toLowerCase()} ${mechanicId}`;

export async function listScopes(oracleIds: string[]): Promise<MarkScopes> {
  const scopes: MarkScopes = new Map();
  const add = (oracle: string, mechanic: string, side: string, about: string) => {
    const key = scopeKey(oracle, mechanic);
    scopes.set(key, { ...scopes.get(key), ...(side === "cause" ? { gives: "itself" } : { watches: about }) });
  };
  const chunks = Array.from({ length: Math.ceil(oracleIds.length / MARK_CHUNK) }, (_, i) => oracleIds.slice(i * MARK_CHUNK, (i + 1) * MARK_CHUNK));
  const pages = await Promise.all(chunks.map((ids) => supabase.from("mark_scopes").select("oracle_id, mechanic_id, side, about").in("oracle_id", ids)));
  for (const { data } of pages) for (const row of data ?? []) add(row.oracle_id, row.mechanic_id, row.side, row.about);
  return scopes;
}

export async function oracleIdsForMechanic(
  mechanicId: string,
  relation?: Agency
): Promise<{ ids: string[]; error: string | null }> {
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase
      .from("card_mechanic_marks")
      .select("oracle_id")
      .eq("mechanic_id", mechanicId)
      .in("status", VISIBLE);
    if (relation === "both") q = q.eq("relation", "both");
    else if (relation) q = q.in("relation", [relation, "both"]);
    // Without an order, pages can overlap and leave cards out.
    const { data, error } = await q.order("oracle_id").order("id").range(from, from + 999);
    if (error) return { ids: [], error: error.message };
    for (const row of data ?? []) ids.push(String((row as { oracle_id: string }).oracle_id).toLowerCase());
    if (!data || data.length < 1000) break;
  }
  return { ids: [...new Set(ids)], error: null };
}

export async function proposeMark(
  userId: string,
  input: {
    oracle_id: string;
    mechanic_id: string;
    relation: Agency;
  }
): Promise<{ mark: MechanicMark | null; error: string | null }> {
  const { data, error } = await supabase
    .from("card_mechanic_marks")
    .insert({
      ...input,
      proposed_by: userId,
      status: "proposed",
    })
    .select(
      "id, oracle_id, mechanic_id, relation, status, proposed_by, locked_by, endorse_count, flag_count"
    )
    .maybeSingle();
  saved(error);
  if (error?.code === "23505") return { mark: null, error: "You already suggested this mark for this card." };
  if (error) return { mark: null, error: error.message };
  return { mark: data as MechanicMark, error: null };
}

export async function updateMark(
  markId: string,
  input: { mechanic_id: string; relation: Agency }
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("card_mechanic_marks")
    .update({
      mechanic_id: input.mechanic_id,
      relation: input.relation,
      updated_at: new Date().toISOString(),
    })
    .eq("id", markId);
  return saved(error);
}

/** Saves the vote. The database updates the mark's totals and status (20270105_mark_suggestions.sql). */
export async function voteMark(
  userId: string,
  markId: string,
  kind: "endorse" | "flag"
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("card_mechanic_votes").upsert({
    mark_id: markId,
    user_id: userId,
    kind,
  });
  return saved(error);
}

export async function lockMark(
  adminId: string,
  markId: string,
  locked: boolean
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("card_mechanic_marks")
    .update({
      status: locked ? "locked" : "accepted",
      // Kept when unlocking: the owner let it through, so one flag only questions it.
      locked_by: adminId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", markId);
  return saved(error);
}

/** Confirm or reject a plotted mechanic so the community table can learn it. */
export async function submitVerdict(
  userId: string,
  oracleId: string,
  mechanicId: string,
  verdict: "validate" | "nullify"
): Promise<{ error: string | null }> {
  const { data, error } = await supabase
    .from("card_mechanic_marks")
    .select("id")
    .eq("oracle_id", oracleId)
    .eq("mechanic_id", mechanicId)
    .limit(1);
  if (error) return { error: error.message };
  let id = (data?.[0] as { id?: string } | undefined)?.id;
  if (!id) {
    const created = await proposeMark(userId, {
      oracle_id: oracleId,
      mechanic_id: mechanicId,
      relation: "both",
    });
    if (!created.mark) return { error: created.error ?? "Could not record that." };
    id = created.mark.id;
  }
  return voteMark(userId, id, verdict === "validate" ? "endorse" : "flag");
}
