import { beforeEach, expect, it, vi } from "vitest";
import type { TakenOut } from "../lib/takenOut";
import { FakeSupabase } from "../test/fakeSupabase";
import { TakenOutStore } from "./takenOutStore";

const TABLE = "suggestion_feedback";
const whim: TakenOut = { card: "whim", theme: "sacrifice", side: "cause", beside: ["furnace"] };
let db: FakeSupabase;

beforeEach(() => {
  localStorage.clear();
  db = new FakeSupabase();
  vi.stubGlobal("fetch", db.fetch);
});

it("saves what was taken out, for the next browser too, and deletes what was put back", async () => {
  const store = new TakenOutStore("me");
  store.takeOut(whim);
  expect(store.list()).toEqual([whim]);
  await store.sync();
  expect(db.rows(TABLE)).toMatchObject([{ user_id: "me", oracle_id: "whim", theme: "sacrifice", side: "cause", beside: ["furnace"] }]);

  localStorage.clear();
  const other = new TakenOutStore("me");
  await other.sync();
  expect(other.list()).toEqual([whim]);
  other.putBack(whim);
  await other.sync();
  expect(db.rows(TABLE)).toEqual([]);
  await store.sync();
  expect(store.list()).toEqual([]);
});

it("keeps it in the browser while the account can't take it, and sends it on the next visit", async () => {
  db.before = () => ({ status: 404, body: { code: "PGRST205", message: "no table" } });
  const store = new TakenOutStore("me");
  store.takeOut(whim);
  await store.sync();
  expect(store.list()).toEqual([whim]);

  db.before = () => {};
  const later = new TakenOutStore("me");
  expect(later.list()).toEqual([whim]);
  await later.sync();
  expect(db.rows(TABLE)).toHaveLength(1);
});
