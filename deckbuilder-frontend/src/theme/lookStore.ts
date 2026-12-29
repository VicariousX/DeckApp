import { AccountSync } from "../lib/accountSync";
import { readPref, writePref } from "../services/userPrefs";
import { isDefault, LOOK_KEYS, readLook, readStoredLook, storeLook, type Look, type LookKey } from "./look";
import { mergePresets } from "./presets";

const COLUMN = "paint_studio";
const SAVE_DELAY = 500;
const UNSENT = "deckapp-look-unsent";

export type LookState = {
  look: Look;
  /** Set while changes can't reach the account. They are still kept in this browser. */
  error: string | null;
};

/**
 * Holds the look, and keeps it in this browser and on the account.
 *
 * Only settings changed here are sent, on top of what the account has at that
 * moment. So a failed load, or a second device, can't wipe the others.
 */
export class LookStore {
  private state: LookState = { look: readStoredLook(), error: null };
  private listeners = new Set<() => void>();
  private userId: string | null = null;
  private changed = new Set<LookKey>();
  private touchedPresets = new Set<string>();
  private readonly sync = new AccountSync(() => this.syncNow(), SAVE_DELAY);

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Call once it is known who is signed in. Null means nobody. */
  setUser(userId: string | null) {
    if (userId === this.userId) return;
    this.sync.stop();
    this.userId = userId;
    this.changed.clear();
    this.touchedPresets.clear();
    if (!userId) {
      this.publish(this.state.look, null);
      return;
    }
    const unsent = readUnsent(userId);
    unsent.keys.forEach((key) => this.changed.add(key));
    unsent.presets.forEach((id) => this.touchedPresets.add(id));
    this.sync.now();
  }

  update(change: Partial<Look> | ((look: Look) => Partial<Look>)) {
    const before = this.state.look;
    const patch = typeof change === "function" ? change(before) : change;
    const keys = Object.keys(patch) as LookKey[];
    if (keys.every((key) => patch[key] === before[key])) return;
    // All of them are sent, also the ones that stay the same: an account from before
    // December 2026 may hold them in an older form that reads differently later on.
    if (patch.presets) {
      const old = new Set(before.presets.map((preset) => preset.id));
      const now = new Set(patch.presets.map((preset) => preset.id));
      for (const id of [...old, ...now]) if (old.has(id) !== now.has(id)) this.touchedPresets.add(id);
    }
    keys.forEach((key) => this.changed.add(key));
    this.publish({ ...before, ...patch }, this.state.error);
    if (this.userId) this.sync.soon();
  }

  private publish(look: Look, error: string | null) {
    this.state = { look, error };
    storeLook(look);
    if (this.userId) writeUnsent(this.userId, [...this.changed], [...this.touchedPresets]);
    this.listeners.forEach((listener) => listener());
  }

  private async syncNow(): Promise<boolean> {
    const userId = this.userId;
    if (!userId) return true;
    const read = await readPref(userId, COLUMN);
    if (this.userId !== userId) return true;
    if (!read.ok) {
      this.publish(this.state.look, read.error);
      return false;
    }

    const saved = readLook(read.value);
    const look: Look = { ...this.state.look };
    for (const key of LOOK_KEYS) {
      if (key in saved && !this.changed.has(key)) Object.assign(look, { [key]: saved[key] });
      // A setting the account has never held, such as the theme before it was saved there.
      else if (!(key in saved) && !isDefault(look, key)) this.changed.add(key);
    }
    if (this.changed.has("presets") && saved.presets) {
      look.presets = mergePresets(saved.presets, look.presets, this.touchedPresets);
    }
    const sending = [...this.changed];
    const presets = [...this.touchedPresets];
    this.publish(look, null);
    if (!sending.length) return true;

    const base = read.value && typeof read.value === "object" ? read.value : {};
    const { error } = await writePref(userId, COLUMN, {
      ...base,
      ...Object.fromEntries(sending.map((key) => [key, look[key]])),
    });
    if (this.userId !== userId) return true;
    if (error) {
      this.publish(this.state.look, error);
      return false;
    }
    for (const key of sending) if (this.state.look[key] === look[key]) this.changed.delete(key);
    if (this.state.look.presets === look.presets) presets.forEach((id) => this.touchedPresets.delete(id));
    this.publish(this.state.look, null);
    return true;
  }
}

type Unsent = { userId: string; keys: LookKey[]; presets: string[] };

function readUnsent(userId: string): Unsent {
  const none: Unsent = { userId, keys: [], presets: [] };
  try {
    const stored = JSON.parse(localStorage.getItem(UNSENT) || "null") as Unsent | null;
    if (stored?.userId !== userId) return none;
    return { userId, keys: stored.keys.filter((key) => LOOK_KEYS.includes(key)), presets: stored.presets };
  } catch {
    return none;
  }
}

function writeUnsent(userId: string, keys: LookKey[], presets: string[]) {
  try {
    if (keys.length) localStorage.setItem(UNSENT, JSON.stringify({ userId, keys, presets }));
    else localStorage.removeItem(UNSENT);
  } catch {
    /* ignore */
  }
}
