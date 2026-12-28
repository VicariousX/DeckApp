import { useSyncExternalStore } from "react";
import { loadCombos, readComboList, saveCombos, type ComboLock } from "../lib/combos";
import { AccountSync } from "../lib/accountSync";
import { readPref, writePref } from "./userPrefs";

const COLUMN = "combos";
const SAVE_DELAY = 600;
const UNSENT = "deckapp.combos.unsent.";

export type ComboState = {
  combos: ComboLock[];
  /** The account copy has been read at least once, or there is no account. */
  loaded: boolean;
  /** Changes made here have not reached the account. */
  unsaved: boolean;
  /** Set while the account can't be read or written. */
  error: string | null;
};

/** null marks a combo deleted here. */
type Edits = Map<string, ComboLock | null>;

/** The account's list with this browser's unsent edits on top. New combos come first. */
export function withEdits(base: ComboLock[], edits: Edits): ComboLock[] {
  const known = new Set(base.map((combo) => combo.id));
  const added = [...edits].filter(([id, combo]) => combo && !known.has(id)).map(([, combo]) => combo as ComboLock);
  const kept = base.flatMap((combo) => {
    const edit = edits.get(combo.id);
    if (edit === null) return [];
    return [edit ?? combo];
  });
  return [...added.reverse(), ...kept];
}

/**
 * One person's combos. Edits show at once and are kept in this browser until the
 * account has them. Every save reads the account first and changes only the
 * combos edited here, so a failed read or a second device can't erase the rest.
 */
export class ComboStore {
  private readonly userId: string | null;
  private base: ComboLock[];
  private edits: Edits = new Map();
  private state: ComboState;
  private listeners = new Set<() => void>();
  private readonly sync = new AccountSync(() => this.syncNow(), SAVE_DELAY);
  private fetched = false;

  constructor(userId: string | null) {
    this.userId = userId;
    const local = loadCombos(userId);
    this.base = local;
    if (userId) {
      const unsent = readUnsent(userId);
      for (const id of unsent.deleted) this.edits.set(id, null);
      for (const combo of local) if (unsent.edited.includes(combo.id)) this.edits.set(combo.id, combo);
    }
    this.state = { combos: local, loaded: !userId, unsaved: this.edits.size > 0, error: null };
  }

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Reads the account again, and sends anything still waiting. */
  refresh = () => {
    if (this.userId) this.sync.now();
  };

  add(combo: ComboLock) {
    this.edit(combo.id, combo);
  }

  /** Applies `change` to the combo as it is now, not as it was when the caller last drew. */
  update(id: string, change: (combo: ComboLock) => ComboLock) {
    const current = this.state.combos.find((combo) => combo.id === id);
    if (!current) return;
    const next = change(current);
    if (next !== current) this.edit(id, { ...next, updated_at: new Date().toISOString() });
  }

  remove(id: string) {
    this.edit(id, null);
  }

  private edit(id: string, combo: ComboLock | null) {
    if (!this.userId) {
      this.base = withEdits(this.base, new Map([[id, combo]]));
      this.publish({});
      return;
    }
    this.edits.set(id, combo);
    this.publish({});
    this.sync.soon();
  }

  private publish(patch: Partial<Pick<ComboState, "loaded" | "error">>) {
    const combos = withEdits(this.base, this.edits);
    this.state = { ...this.state, ...patch, combos, unsaved: this.edits.size > 0 };
    saveCombos(this.userId, combos);
    if (this.userId) writeUnsent(this.userId, this.edits);
    this.listeners.forEach((listener) => listener());
  }

  private async syncNow(): Promise<boolean> {
    const userId = this.userId;
    if (!userId) return true;
    const read = await readPref(userId, COLUMN);
    if (!read.ok) {
      this.publish({ error: read.error });
      return false;
    }
    const remote = readComboList(read.value);
    if (!this.fetched && !remote.length) {
      // An account that never had combos takes the ones already in this browser.
      for (const combo of this.base) if (!this.edits.has(combo.id)) this.edits.set(combo.id, combo);
    }
    this.fetched = true;
    this.base = remote;
    const sending = new Map(this.edits);
    this.publish({ loaded: true, error: null });
    if (!sending.size) return true;

    const next = withEdits(remote, sending);
    const { error } = await writePref(userId, COLUMN, next);
    if (error) {
      this.publish({ error });
      return false;
    }
    this.base = next;
    for (const [id, combo] of sending) if (this.edits.get(id) === combo) this.edits.delete(id);
    this.publish({ error: null });
    return true;
  }
}

type Unsent = { edited: string[]; deleted: string[] };

function readUnsent(userId: string): Unsent {
  try {
    const raw = JSON.parse(localStorage.getItem(UNSENT + userId) || "{}") as Partial<Unsent>;
    return { edited: raw.edited ?? [], deleted: raw.deleted ?? [] };
  } catch {
    return { edited: [], deleted: [] };
  }
}

function writeUnsent(userId: string, edits: Edits) {
  const unsent: Unsent = { edited: [], deleted: [] };
  for (const [id, combo] of edits) (combo ? unsent.edited : unsent.deleted).push(id);
  try {
    if (edits.size) localStorage.setItem(UNSENT + userId, JSON.stringify(unsent));
    else localStorage.removeItem(UNSENT + userId);
  } catch {
    /* ignore */
  }
}

const stores = new Map<string, ComboStore>();

/** The Combos page and the deck page share one store per person. */
export function comboStore(userId: string | null): ComboStore {
  const key = userId ?? "";
  let store = stores.get(key);
  if (!store) {
    store = new ComboStore(userId);
    stores.set(key, store);
  }
  return store;
}

export function useCombos(userId: string | null): ComboState {
  const store = comboStore(userId);
  return useSyncExternalStore(store.subscribe, store.getState);
}
