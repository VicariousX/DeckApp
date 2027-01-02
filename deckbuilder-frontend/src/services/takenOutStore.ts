import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "../lib/supabaseClient";
import { readTaken, takenKey, withTaken, type TakenOut } from "../lib/takenOut";

const STORE = "deckapp.suggest.out.";
const TABLE = "suggestion_feedback";
const NONE: TakenOut[] = [];

/** `waiting` holds the keys the account doesn't know about yet: taken out when still in the list, put back when not. */
type Held = { list: TakenOut[]; waiting: string[] };

function load(userId: string): Held {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE + userId) || "null") as Partial<Held> | null;
    return { list: readTaken(raw?.list), waiting: Array.isArray(raw?.waiting) ? raw.waiting.filter((key) => typeof key === "string") : [] };
  } catch {
    return { list: [], waiting: [] };
  }
}

/**
 * What one person took out of suggestions. It shows at once and is kept in this browser until the
 * account has it. The account's copy is also what the marks are corrected from.
 */
export class TakenOutStore {
  private readonly userId: string;
  private held: Held;
  private heard = new Set<() => void>();
  private queue: Promise<void> = Promise.resolve();

  constructor(userId: string) {
    this.userId = userId;
    this.held = load(userId);
  }

  list = () => this.held.list;
  subscribe = (tell: () => void) => {
    this.heard.add(tell);
    return () => {
      this.heard.delete(tell);
    };
  };

  takeOut(item: TakenOut) {
    this.change(withTaken(this.held.list, item), takenKey(item));
  }

  putBack(item: Pick<TakenOut, "card" | "theme">) {
    this.change(this.held.list.filter((one) => takenKey(one) !== takenKey(item)), takenKey(item));
  }

  /** Sends what waits, then reads the account. One at a time. What fails waits for the next change or visit. */
  sync = () => (this.queue = this.queue.then(() => this.run()).catch(() => {}));

  private change(list: TakenOut[], key: string) {
    this.set({ list, waiting: [...new Set([...this.held.waiting, key])] });
    void this.sync();
  }

  private set(next: Held) {
    this.held = next;
    try {
      localStorage.setItem(STORE + this.userId, JSON.stringify(next));
    } catch {
      /* a full browser store: the account still gets it */
    }
    this.heard.forEach((tell) => tell());
  }

  private async run() {
    for (const key of this.held.waiting) {
      const item = this.held.list.find((one) => takenKey(one) === key);
      const at = key.indexOf(" ");
      const { error } = item
        ? await supabase.from(TABLE).upsert({ user_id: this.userId, theme: item.theme, oracle_id: item.card, side: item.side, beside: item.beside }, { onConflict: "user_id,theme,oracle_id" })
        : await supabase.from(TABLE).delete().eq("user_id", this.userId).eq("theme", key.slice(0, at)).eq("oracle_id", key.slice(at + 1));
      if (error) return;
      // Changed again while it was being sent: that waits for the next round.
      if (this.held.list.find((one) => takenKey(one) === key) === item) this.set({ ...this.held, waiting: this.held.waiting.filter((one) => one !== key) });
    }
    const { data, error } = await supabase.from(TABLE).select("oracle_id, theme, side, beside").eq("user_id", this.userId);
    if (error) return;
    const account = readTaken((data as { oracle_id: string }[]).map(({ oracle_id, ...row }) => ({ ...row, card: oracle_id })));
    const waiting = new Set(this.held.waiting);
    const list = [...account.filter((item) => !waiting.has(takenKey(item))), ...this.held.list.filter((item) => waiting.has(takenKey(item)))];
    if (JSON.stringify(list) !== JSON.stringify(this.held.list)) this.set({ ...this.held, list });
  }
}

const stores = new Map<string, TakenOutStore>();
export function takenOutStore(userId: string): TakenOutStore {
  const store = stores.get(userId) ?? new TakenOutStore(userId);
  stores.set(userId, store);
  return store;
}

const silent = () => () => {};
/** The person's list, read from the account once `open`. */
export function useTakenOut(userId: string | null, open = true): TakenOut[] {
  const store = userId ? takenOutStore(userId) : null;
  useEffect(() => {
    if (open) void store?.sync();
  }, [store, open]);
  return useSyncExternalStore(store?.subscribe ?? silent, store?.list ?? (() => NONE));
}
