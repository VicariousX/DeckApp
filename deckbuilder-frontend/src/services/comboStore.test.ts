import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCombos, newCombo, saveCombos, type ComboLock } from "../lib/combos";

const account = vi.hoisted(() => ({
  combos: [] as unknown,
  readFails: false,
  writeFails: false,
  writes: 0,
  duringRead: null as null | (() => void),
}));

vi.mock("./userPrefs", () => ({
  readPref: async () => {
    const value = structuredClone(account.combos);
    account.duringRead?.();
    return account.readFails ? { ok: false, error: "offline" } : { ok: true, value };
  },
  writePref: async (_user: string, _column: string, value: unknown) => {
    account.writes += 1;
    if (account.writeFails) return { error: "offline" };
    account.combos = structuredClone(value);
    return { error: null };
  },
}));

import { ComboStore } from "./comboStore";

const names = (list: unknown) => (list as ComboLock[]).map((combo) => combo.name);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(account, { combos: [], readFails: false, writeFails: false, writes: 0, duringRead: null });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("combos on the account", () => {
  it("keeps the saved combos when the first load fails and a new one is made", async () => {
    account.combos = [newCombo("Saved A"), newCombo("Saved B")];
    account.readFails = true;
    const store = new ComboStore("me");
    store.refresh();
    await vi.advanceTimersByTimeAsync(100);
    store.add(newCombo("Made offline"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.writes).toBe(0);
    expect(store.getState()).toMatchObject({ unsaved: true, error: "offline" });

    account.readFails = false;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(names(account.combos)).toEqual(["Made offline", "Saved A", "Saved B"]);
    expect(store.getState()).toMatchObject({ unsaved: false, error: null });
  });

  it("keeps a combo another device added in the meantime", async () => {
    const mine = newCombo("Mine");
    account.combos = [mine];
    const store = new ComboStore("me");
    store.refresh();
    await vi.advanceTimersByTimeAsync(10);
    account.combos = [newCombo("From my phone"), mine];
    store.update(mine.id, (combo) => ({ ...combo, name: "Renamed" }));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(names(account.combos)).toEqual(["From my phone", "Renamed"]);
  });

  it("sends a burst of typing once", async () => {
    const combo = newCombo("A");
    account.combos = [combo];
    const store = new ComboStore("me");
    store.refresh();
    await vi.advanceTimersByTimeAsync(10);
    for (const name of ["Ab", "Abc", "Abcd"]) store.update(combo.id, (c) => ({ ...c, name }));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(account.writes).toBe(1);
    expect(names(account.combos)).toEqual(["Abcd"]);
  });

  it("does not lose an edit made while a save is on its way", async () => {
    const combo = newCombo("A");
    account.combos = [combo];
    const store = new ComboStore("me");
    store.refresh();
    await vi.advanceTimersByTimeAsync(10);
    store.update(combo.id, (c) => ({ ...c, name: "First" }));
    account.duringRead = () => {
      account.duringRead = null;
      queueMicrotask(() => queueMicrotask(() => store.update(combo.id, (c) => ({ ...c, name: "Second" }))));
    };
    await vi.advanceTimersByTimeAsync(3_000);
    expect(names(account.combos)).toEqual(["Second"]);
    expect(store.getState().unsaved).toBe(false);
  });

  it("sends unsent edits and deletions after a reload", async () => {
    const [keep, drop] = [newCombo("Keep"), newCombo("Drop")];
    account.combos = [keep, drop];
    account.writeFails = true;
    const before = new ComboStore("me");
    before.refresh();
    await vi.advanceTimersByTimeAsync(10);
    before.update(keep.id, (c) => ({ ...c, name: "Kept" }));
    before.remove(drop.id);

    account.writeFails = false;
    const after = new ComboStore("me");
    expect(names(after.getState().combos)).toEqual(["Kept"]);
    after.refresh();
    await vi.advanceTimersByTimeAsync(10);
    expect(names(account.combos)).toEqual(["Kept"]);
  });

  it("uploads this browser's combos to an account that has none", async () => {
    saveCombos("me", [newCombo("Old local")]);
    const store = new ComboStore("me");
    store.refresh();
    await vi.advanceTimersByTimeAsync(10);
    expect(names(account.combos)).toEqual(["Old local"]);
  });

  it("works signed out, in this browser only", () => {
    const store = new ComboStore(null);
    const combo = newCombo("Local");
    store.add(combo);
    store.update(combo.id, (c) => ({ ...c, name: "Local 2" }));
    expect(names(loadCombos(null))).toEqual(["Local 2"]);
    store.remove(combo.id);
    expect(loadCombos(null)).toEqual([]);
    expect(account.writes).toBe(0);
  });
});
