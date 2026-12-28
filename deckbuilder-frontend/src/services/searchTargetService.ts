import { readPref, writePref } from "./userPrefs";

export type TargetKind = "collection" | "deck" | "drawer";

export type SearchTargetRef = {
  kind: TargetKind;
  id: string;
  name: string;
};

const LAST_KEY = "deckapp.search.lastTarget";
const PINNED_KEY = "deckapp.search.pinnedTargets";

export function loadLastTarget(): string {
  try {
    return localStorage.getItem(LAST_KEY) || "";
  } catch {
    return "";
  }
}

export function saveLastTarget(key: string) {
  try {
    if (key) localStorage.setItem(LAST_KEY, key);
    else localStorage.removeItem(LAST_KEY);
  } catch {
    /* ignore */
  }
}

export function loadPinnedTargets(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function savePinnedTargets(keys: string[]) {
  try {
    localStorage.setItem(PINNED_KEY, JSON.stringify(keys));
  } catch {
    /* ignore */
  }
}

export function togglePinnedTarget(key: string): string[] {
  const current = loadPinnedTargets();
  const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
  savePinnedTargets(next);
  return next;
}

const asTargets = (value: unknown) => (Array.isArray(value) ? (value as SearchTargetRef[]) : []);

export async function loadSearchTargets(userId: string): Promise<SearchTargetRef[]> {
  const read = await readPref(userId, "search_targets");
  return read.ok ? asTargets(read.value) : [];
}

export async function setTargetable(
  userId: string,
  ref: SearchTargetRef,
  on: boolean
): Promise<{ error: string | null }> {
  const read = await readPref(userId, "search_targets");
  if (!read.ok) return { error: read.error };
  const others = asTargets(read.value).filter((t) => !(t.kind === ref.kind && t.id === ref.id));
  return writePref(userId, "search_targets", on ? [...others, ref] : others);
}
