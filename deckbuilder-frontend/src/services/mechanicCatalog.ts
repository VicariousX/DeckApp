import { supabase } from "../lib/supabaseClient";
import { MECHANIC_FAMILIES, allMechanics, applyCatalog, mechanicById, type MechanicDef, type MechanicFamilyDef } from "../lib/mechanics/catalog";
import { isJoinedTheme } from "../lib/suggest";

/** Kept so the next visit starts with the marks of the last one, before the database answers. */
const CACHE = "deckapp.mechanics";
const PAGE = 1000;

type MechanicRow = { id: string; name: string; family: string; hint: string; fed_by?: string[]; card_type?: string | null; retired?: boolean };
type FamilyRow = { id: string; label: string; sort: number };

const fromRow = (row: MechanicRow): MechanicDef => ({
  id: row.id,
  name: row.name,
  family: row.family,
  hint: row.hint,
  ...(row.fed_by?.length ? { fedBy: row.fed_by } : {}),
  ...(row.card_type ? { cardType: row.card_type } : {}),
  ...(row.retired ? { retired: true } : {}),
});

const toRow = (def: MechanicDef) => ({
  name: def.name,
  family: def.family,
  hint: def.hint,
  fed_by: def.fedBy ?? [],
  card_type: def.cardType ?? null,
  retired: Boolean(def.retired),
});

function remember() {
  try {
    localStorage.setItem(CACHE, JSON.stringify({ families: MECHANIC_FAMILIES, mechanics: allMechanics() }));
  } catch {
    /* a full browser store only means the next visit starts from the built-in list */
  }
}

function recall() {
  try {
    const kept = JSON.parse(localStorage.getItem(CACHE) || "null") as { families: MechanicFamilyDef[]; mechanics: MechanicDef[] } | null;
    if (kept?.families?.length && kept.mechanics?.length) applyCatalog(kept.families, kept.mechanics);
  } catch {
    localStorage.removeItem(CACHE);
  }
}

/** Counts saves, so a read that began before one can't undo it on screen. */
let saves = 0;

/** Reads the catalog from the database. The list already here stays if that fails. */
export async function loadMechanics(): Promise<{ error: string | null }> {
  const before = saves;
  const families = await supabase.from("mechanic_families").select("*").order("sort");
  if (families.error) return { error: families.error.message };
  const rows: MechanicRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("mechanics").select("*").order("id").range(from, from + PAGE - 1);
    if (error) return { error: error.message };
    rows.push(...(data as MechanicRow[]));
    if (data.length < PAGE) break;
  }
  if (before === saves) {
    applyCatalog((families.data as FamilyRow[]).map(({ id, label }) => ({ id, label })), rows.map(fromRow));
    remember();
  }
  return { error: null };
}

/** Starts with what the last visit saw, then catches up. */
export function bootMechanics() {
  recall();
  return loadMechanics();
}

/** How many cards have each mark, by mark id. Null where the database can't say. */
export async function loadMarkCounts(): Promise<Record<string, number> | null> {
  const { data, error } = await supabase.rpc("mechanic_card_counts");
  return error ? null : (data as Record<string, number>);
}

function slug(name: string): string {
  return name.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}

/** An id nothing has yet. It never changes after, because marks on cards are stored under it. */
export function freeId(name: string, taken: (id: string) => boolean): string {
  const base = slug(name) || "mark";
  if (!taken(base)) return base;
  for (let n = 2; ; n += 1) if (!taken(`${base}-${n}`)) return `${base}-${n}`;
}

export const newMechanicId = (name: string) => freeId(name, (id) => Boolean(mechanicById(id)) || isJoinedTheme(id));
export const newFamilyId = (label: string) => freeId(label, (id) => MECHANIC_FAMILIES.some((family) => family.id === id));

const explain = (error: { code?: string; message: string }) =>
  error.code === "42501"
    ? "Only the owner's account can change the catalog."
    : error.code === "PGRST204"
      ? "The database isn't ready for catalog changes yet."
      : error.message;

/** Shows a change at once, and takes it back if the database refuses it. */
async function change(
  families: MechanicFamilyDef[],
  mechanics: MechanicDef[],
  write: () => PromiseLike<{ error: { code?: string; message: string } | null }>
): Promise<{ error: string | null }> {
  const was = { families: [...MECHANIC_FAMILIES], mechanics: allMechanics() };
  saves += 1;
  applyCatalog(families, mechanics);
  const { error } = await write();
  if (error) applyCatalog(was.families, was.mechanics);
  else remember();
  return { error: error ? explain(error) : null };
}

/** Changes a row, or adds it if there is none. A change the database refuses also touches no row, and then adding fails. */
async function put(table: string, id: string, row: object, extra: object = {}) {
  const changed = await supabase.from(table).update(row).eq("id", id).select("id");
  if (changed.error || changed.data.length) return changed;
  return supabase.from(table).insert({ id, ...row, ...extra });
}

export function saveMechanic(def: MechanicDef) {
  return change([...MECHANIC_FAMILIES], [...allMechanics().filter((item) => item.id !== def.id), def], () => put("mechanics", def.id, toRow(def)));
}

export function saveFamily(family: MechanicFamilyDef) {
  const at = MECHANIC_FAMILIES.findIndex((item) => item.id === family.id);
  const families = at < 0 ? [...MECHANIC_FAMILIES, family] : MECHANIC_FAMILIES.map((item) => (item.id === family.id ? family : item));
  return change(families, allMechanics(), () => put("mechanic_families", family.id, { label: family.label }, { sort: at < 0 ? families.length : at }));
}
