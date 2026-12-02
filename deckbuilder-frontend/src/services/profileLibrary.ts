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

let boundUser: string | null = null;
let ready = false;
let folders: DeckFolder[] = [];
let assignments: FolderAssignments = {};
let layouts: ListLayoutMap = {};
const pendingLayouts = new Map<string, ListColumnLayout>();
let queue: Promise<void> = Promise.resolve();

function enqueue(job: () => Promise<void>) {
  queue = queue.then(job, job);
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
  localStorage.setItem(FOLDER_PREFIX + userId, JSON.stringify(folders));
  localStorage.setItem(ASSIGN_PREFIX + userId, JSON.stringify(assignments));
  for (const [deckId, boards] of Object.entries(layouts)) {
    for (const [board, layout] of Object.entries(boards)) {
      localStorage.setItem(`${LIST_PREFIX}${deckId}.${board}`, JSON.stringify(layout));
    }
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

function push(patch: PrefsRow) {
  const userId = boundUser;
  if (!userId || !ready) return;
  const body = {
    user_id: userId,
    ...structuredClone(patch),
    updated_at: new Date().toISOString(),
  };
  enqueue(async () => {
    await supabase.from("user_prefs").upsert(body, { onConflict: "user_id" });
  });
}

function applyPendingLayouts() {
  if (!pendingLayouts.size) return false;
  for (const [key, layout] of pendingLayouts) {
    const dot = key.lastIndexOf(".");
    if (dot <= 0) continue;
    const deckId = key.slice(0, dot);
    const board = key.slice(dot + 1);
    layouts = { ...layouts, [deckId]: { ...(layouts[deckId] ?? {}), [board]: layout } };
  }
  pendingLayouts.clear();
  return true;
}

/** Load folders, deck placement, and list columns from the profile. Browser copies are uploaded once if the profile is empty. */
export async function hydrateProfileLibrary(userId: string): Promise<{
  folders: DeckFolder[];
  assignments: FolderAssignments;
}> {
  if (boundUser === userId && ready) {
    return { folders, assignments };
  }
  boundUser = userId;
  ready = false;
  const { data, error } = await supabase
    .from("user_prefs")
    .select("deck_folders, deck_folder_assignments, list_layouts")
    .eq("user_id", userId)
    .maybeSingle();

  const localFolders = readLocalFolders(userId);
  const localAssignments = readLocalAssignments(userId);
  const localLayouts = readLocalLayouts();
  if (error || !data) {
    folders = localFolders;
    assignments = localAssignments;
    layouts = localLayouts;
    ready = false;
    return { folders, assignments };
  }

  const row = data as PrefsRow;
  folders = cleanFolders(row.deck_folders);
  assignments = cleanAssignments(row.deck_folder_assignments);
  layouts = cleanLayouts(row.list_layouts);
  const patch: PrefsRow = {};
  if (!folders.length && localFolders.length) {
    folders = localFolders;
    patch.deck_folders = folders;
  }
  if (!Object.keys(assignments).length && Object.keys(localAssignments).length) {
    assignments = localAssignments;
    patch.deck_folder_assignments = assignments;
  }
  let layoutsChanged = false;
  for (const [deckId, boards] of Object.entries(localLayouts)) {
    if (layouts[deckId]) continue;
    const useful = Object.fromEntries(
      Object.entries(boards).filter(([, layout]) => !isDefaultLayout(layout))
    );
    if (!Object.keys(useful).length) continue;
    layouts = { ...layouts, [deckId]: useful };
    layoutsChanged = true;
  }
  if (applyPendingLayouts()) layoutsChanged = true;
  if (layoutsChanged) patch.list_layouts = layouts;
  ready = true;
  writeLocalCache(userId);
  if (Object.keys(patch).length) push(patch);
  return { folders, assignments };
}

export function persistProfileFolders(userId: string, next: DeckFolder[]) {
  boundUser = userId;
  folders = next;
  localStorage.setItem(FOLDER_PREFIX + userId, JSON.stringify(next));
  if (ready) push({ deck_folders: next });
}

export function persistProfileAssignments(userId: string, next: FolderAssignments) {
  boundUser = userId;
  assignments = next;
  localStorage.setItem(ASSIGN_PREFIX + userId, JSON.stringify(next));
  if (ready) push({ deck_folder_assignments: next });
}

export function noteListLayout(deckId: string, board: string, layout: ListColumnLayout) {
  if (!boundUser || !ready) {
    pendingLayouts.set(`${deckId}.${board}`, layout);
    return;
  }
  layouts = { ...layouts, [deckId]: { ...(layouts[deckId] ?? {}), [board]: layout } };
  push({ list_layouts: layouts });
}
