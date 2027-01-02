import { AccountSync } from "../lib/accountSync";
import { supabase } from "../lib/supabaseClient";
import type { DeckFolder } from "./deckFolders";
import type { ListColumnLayout } from "../lib/deckPreferences";

export type FolderAssignments = Record<string, string>;
export type ListLayoutMap = Record<string, Record<string, ListColumnLayout>>;

type PrefsRow = {
  deck_folders?: unknown;
  deck_folder_assignments?: unknown;
  list_layouts?: unknown;
};

const FOLDER_PREFIX = "deckapp-folders:";
const ASSIGN_PREFIX = "deckapp-folder-assign:";
const LIST_PREFIX = "deckapp.listColumns.";

/**
 * Changes the account doesn't have yet, one per folder, deck or list, so that saving them never
 * touches what another device changed. They are kept in this browser until they are saved.
 * Null takes a folder away, or a deck out of its folder.
 */
type Edits = {
  folders: Record<string, DeckFolder | null>;
  assignments: Record<string, string | null>;
  layouts: Record<string, ListColumnLayout>;
};

const UNSENT_PREFIX = "deckapp.library.unsent.";
const SAVE_DELAY = 400;

let boundUser: string | null = null;
let ready = false;
let folders: DeckFolder[] = [];
let assignments: FolderAssignments = {};
let layouts: ListLayoutMap = {};
let edits: Edits = noEdits();
const sync = new AccountSync(() => syncNow(), SAVE_DELAY);

function noEdits(): Edits {
  return { folders: {}, assignments: {}, layouts: {} };
}

function readUnsent(userId: string): Edits {
  try {
    return { ...noEdits(), ...(JSON.parse(localStorage.getItem(UNSENT_PREFIX + userId) || "{}") as Partial<Edits>) };
  } catch {
    return noEdits();
  }
}

function keepUnsent(userId: string) {
  store(UNSENT_PREFIX + userId, hasEdits(edits) ? edits : null);
}

function hasEdits(all: Edits) {
  return Object.values(all).some((part) => Object.keys(part).length > 0);
}

function store(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* A full browser store must not stop the change from going to the account. */
  }
}

function cleanFolders(raw: unknown): DeckFolder[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const folder = item as DeckFolder;
    if (typeof folder.id !== "string" || typeof folder.name !== "string") return [];
    return [{ id: folder.id, name: folder.name, parentId: folder.parentId ?? null }];
  });
}

function cleanAssignments(raw: unknown): FolderAssignments {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: FolderAssignments = {};
  for (const [deckId, folderId] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof folderId === "string" && folderId) out[deckId] = folderId;
  }
  return out;
}

function cleanLayout(raw: unknown): ListColumnLayout | null {
  if (!raw || typeof raw !== "object") return null;
  const layout = raw as ListColumnLayout;
  if (!Array.isArray(layout.columns)) return null;
  const columns = layout.columns.filter(
    (col) => col && typeof col.id === "string" && typeof col.name === "string"
  );
  if (!columns.length) return null;
  const placement: Record<string, string> = {};
  if (layout.placement && typeof layout.placement === "object") {
    for (const [cardId, columnId] of Object.entries(layout.placement)) {
      if (typeof columnId === "string") placement[cardId] = columnId;
    }
  }
  return { columns, placement };
}

function cleanLayouts(raw: unknown): ListLayoutMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ListLayoutMap = {};
  for (const [deckId, boards] of Object.entries(raw as Record<string, unknown>)) {
    if (!boards || typeof boards !== "object" || Array.isArray(boards)) continue;
    const next: Record<string, ListColumnLayout> = {};
    for (const [board, layout] of Object.entries(boards as Record<string, unknown>)) {
      const clean = cleanLayout(layout);
      if (clean) next[board] = clean;
    }
    if (Object.keys(next).length) out[deckId] = next;
  }
  return out;
}

function readLocalFolders(userId: string): DeckFolder[] {
  try {
    return cleanFolders(JSON.parse(localStorage.getItem(FOLDER_PREFIX + userId) || "[]"));
  } catch {
    return [];
  }
}

function readLocalAssignments(userId: string): FolderAssignments {
  try {
    return cleanAssignments(JSON.parse(localStorage.getItem(ASSIGN_PREFIX + userId) || "{}"));
  } catch {
    return {};
  }
}

function readLocalLayouts(): ListLayoutMap {
  const out: ListLayoutMap = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(LIST_PREFIX)) continue;
      const rest = key.slice(LIST_PREFIX.length);
      const dot = rest.lastIndexOf(".");
      if (dot <= 0) continue;
      const layout = cleanLayout(JSON.parse(localStorage.getItem(key) || "null"));
      if (!layout) continue;
      const deckId = rest.slice(0, dot);
      const board = rest.slice(dot + 1);
      out[deckId] = { ...(out[deckId] ?? {}), [board]: layout };
    }
  } catch {
    /* ignore a broken browser copy */
  }
  return out;
}

function writeLocalCache(userId: string) {
  store(FOLDER_PREFIX + userId, folders);
  store(ASSIGN_PREFIX + userId, assignments);
  for (const [deckId, boards] of Object.entries(layouts)) {
    for (const [board, layout] of Object.entries(boards)) store(`${LIST_PREFIX}${deckId}.${board}`, layout);
  }
}

function isDefaultLayout(layout: ListColumnLayout) {
  return (
    layout.columns.length === 1 &&
    layout.columns[0]?.id === "col-default" &&
    layout.columns[0]?.name === "Cards" &&
    Object.keys(layout.placement).length === 0
  );
}

/** The account's copy with the unsaved changes on top. */
function withEdits(base: { folders: DeckFolder[]; assignments: FolderAssignments; layouts: ListLayoutMap }, all: Edits) {
  const known = new Set(base.folders.map((folder) => folder.id));
  const nextFolders = [
    ...base.folders.flatMap((folder) => (folder.id in all.folders ? (all.folders[folder.id] ?? []) : folder)),
    ...Object.values(all.folders).filter((folder): folder is DeckFolder => folder !== null && !known.has(folder.id)),
  ];
  const nextAssignments = { ...base.assignments };
  for (const [deckId, folderId] of Object.entries(all.assignments)) {
    if (folderId) nextAssignments[deckId] = folderId;
    else delete nextAssignments[deckId];
  }
  const nextLayouts = { ...base.layouts };
  for (const [key, layout] of Object.entries(all.layouts)) {
    const dot = key.lastIndexOf(".");
    const deckId = key.slice(0, dot);
    nextLayouts[deckId] = { ...(nextLayouts[deckId] ?? {}), [key.slice(dot + 1)]: layout };
  }
  return { folders: nextFolders, assignments: nextAssignments, layouts: nextLayouts };
}

/** What changed from one list of folders, or of decks in folders, to the next. */
function changed<T>(before: Record<string, T>, after: Record<string, T>): Record<string, T | null> {
  const out: Record<string, T | null> = {};
  for (const id of Object.keys(before)) if (!(id in after)) out[id] = null;
  for (const [id, value] of Object.entries(after)) if (JSON.stringify(before[id]) !== JSON.stringify(value)) out[id] = value;
  return out;
}

const byId = (list: DeckFolder[]) => Object.fromEntries(list.map((folder) => [folder.id, folder]));

async function isSignedIn(userId: string) {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id === userId;
}

/** Reads the account, and sends what it doesn't have. False means it has to be tried again. */
async function syncNow(): Promise<boolean> {
  const userId = boundUser;
  if (!userId) return true;
  const { data, error } = await supabase
    .from("user_prefs")
    .select("deck_folders, deck_folder_assignments, list_layouts")
    .eq("user_id", userId)
    .maybeSingle();
  if (boundUser !== userId) return true;
  if (error) return false;
  // A new account has no row until something is saved. Someone who just signed out gets none
  // either, and that must not be taken for an empty account.
  if (!data && ready && !(await isSignedIn(userId))) return false;
  if (boundUser !== userId) return true;

  const row = (data ?? {}) as PrefsRow;
  const account = {
    folders: cleanFolders(row.deck_folders),
    assignments: cleanAssignments(row.deck_folder_assignments),
    layouts: cleanLayouts(row.list_layouts),
  };
  if (!ready) {
    // An account that never had any takes the ones already in this browser.
    if (!account.folders.length) edits.folders = { ...byId(readLocalFolders(userId)), ...edits.folders };
    if (!Object.keys(account.assignments).length) edits.assignments = { ...readLocalAssignments(userId), ...edits.assignments };
    for (const [deckId, boards] of Object.entries(readLocalLayouts())) {
      if (account.layouts[deckId]) continue;
      for (const [board, layout] of Object.entries(boards)) {
        if (!isDefaultLayout(layout)) edits.layouts[`${deckId}.${board}`] ??= layout;
      }
    }
  }
  ready = true;
  const sending = structuredClone(edits);
  const next = withEdits(account, sending);
  ({ folders, assignments, layouts } = next);
  writeLocalCache(userId);
  keepUnsent(userId);
  if (!hasEdits(sending)) return true;

  const body: Record<string, unknown> = { user_id: userId, updated_at: new Date().toISOString() };
  if (Object.keys(sending.folders).length) body.deck_folders = next.folders;
  if (Object.keys(sending.assignments).length) body.deck_folder_assignments = next.assignments;
  if (Object.keys(sending.layouts).length) body.list_layouts = next.layouts;
  const { error: writeError } = await supabase.from("user_prefs").upsert(body, { onConflict: "user_id" });
  if (boundUser !== userId) return true;
  if (writeError) return false;
  // A change made while this was being sent waits for the next save.
  for (const part of ["folders", "assignments", "layouts"] as const) {
    for (const [id, value] of Object.entries(sending[part])) {
      if (JSON.stringify(edits[part][id]) === JSON.stringify(value)) delete edits[part][id];
    }
  }
  keepUnsent(userId);
  return true;
}

let opening: Promise<void> | null = null;

function bind(userId: string) {
  if (boundUser === userId) return;
  // Lists moved before the account was known belong to whoever it turns out to be.
  const early = boundUser ? {} : edits.layouts;
  sync.stop();
  opening = null;
  boundUser = userId;
  ready = false;
  folders = readLocalFolders(userId);
  assignments = readLocalAssignments(userId);
  layouts = readLocalLayouts();
  const unsent = readUnsent(userId);
  edits = { ...unsent, layouts: { ...unsent.layouts, ...early } };
}

/**
 * Loads folders, deck placement and list columns from the account. When it can't be reached this
 * gives what the browser has, and keeps trying. Changes made meanwhile are saved once it answers.
 */
export async function hydrateProfileLibrary(userId: string): Promise<{
  folders: DeckFolder[];
  assignments: FolderAssignments;
}> {
  bind(userId);
  if (!ready) {
    const run = (opening ??= sync.now());
    await run;
    if (opening === run) opening = null;
  }
  return { folders, assignments };
}

export function persistProfileFolders(userId: string, next: DeckFolder[]) {
  bind(userId);
  Object.assign(edits.folders, changed(byId(folders), byId(next)));
  folders = next;
  store(FOLDER_PREFIX + userId, next);
  keepUnsent(userId);
  sync.soon();
}

export function persistProfileAssignments(userId: string, next: FolderAssignments) {
  bind(userId);
  Object.assign(edits.assignments, changed(assignments, next));
  assignments = next;
  store(ASSIGN_PREFIX + userId, next);
  keepUnsent(userId);
  sync.soon();
}

export function noteListLayout(deckId: string, board: string, layout: ListColumnLayout) {
  edits.layouts[`${deckId}.${board}`] = layout;
  layouts = { ...layouts, [deckId]: { ...(layouts[deckId] ?? {}), [board]: layout } };
  if (!boundUser) return;
  keepUnsent(boundUser);
  sync.soon();
}
