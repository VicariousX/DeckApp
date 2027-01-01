import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase } from "../test/fakeSupabase";
import { seedDeck, USER_ID } from "../test/seedDeck";
import type { DeckToken } from "../lib/deck/deckTokens";
import type { DeckCard } from "../types/deck";

let db: FakeSupabase;
let deckId: string;

beforeEach(() => {
  db = new FakeSupabase();
  deckId = seedDeck(db);
  vi.stubGlobal("fetch", db.fetch);
  vi.resetModules();
});

/** The same account somewhere else: nothing in the browser and nothing in memory. */
function anotherDevice() {
  localStorage.clear();
  vi.resetModules();
}

/** What an account that has not had the migration answers. */
function withoutTables() {
  db.before = ({ table }) =>
    table === "deck_extras" || table === "deck_history"
      ? { status: 404, body: { code: "PGRST205", message: "Could not find the table", details: null, hint: null } }
      : undefined;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const card = (name: string) => ({ oracle_id: name, scryfall_id: name, name, type_line: "", mana_cost: null, cmc: 1, quantity: 1, board: "main" }) as DeckCard;
const token = (id: string, quantity = 1): DeckToken => ({ id, name: id, type_line: "Token", quantity, kind: "token", sources: [], included: true, source: "manual" });

describe("restore history", () => {
  const services = () => import("./deckHistory");

  it("follows the account to another device", async () => {
    const here = await services();
    here.rememberDeck(deckId, [card("Sol Ring")], "Removed card");
    await settle();
    expect(localStorage.getItem(`deckapp-history:${deckId}`)).toBeNull();
    anotherDevice();
    const versions = await (await services()).openHistory(deckId);
    expect(versions.map((snap) => [snap.label, snap.cards[0].name])).toEqual([["Removed card", "Sol Ring"]]);
  });

  it("takes along what an older version of the app left in the browser", async () => {
    const old = [{ at: "2026-12-20T10:00:00.000Z", label: "Old", cards: [card("Forest")] }];
    localStorage.setItem(`deckapp-history:${deckId}`, JSON.stringify(old));
    db.rows("deck_history").push({ deck_id: deckId, at: "2026-12-21T10:00:00+00:00", label: "Saved", cards: [card("Island")] });
    const versions = await (await services()).openHistory(deckId);
    expect(versions.map((snap) => snap.label)).toEqual(["Saved", "Old"]);
    expect(db.rows("deck_history")).toHaveLength(2);
  });

  it("keeps working in the browser when the account can't take it, and catches up later", async () => {
    withoutTables();
    const here = await services();
    here.rememberDeck(deckId, [card("Sol Ring")], "First");
    await settle();
    expect((await here.openHistory(deckId)).map((snap) => snap.label)).toEqual(["First"]);
    db.before = () => {};
    await here.openHistory(deckId);
    expect(db.rows("deck_history")).toHaveLength(1);
    expect(here.loadHistory(deckId)).toHaveLength(1);
  });

  it("keeps the twelve newest versions", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const here = await services();
    for (let n = 0; n < 15; n++) {
      vi.setSystemTime(Date.UTC(2027, 0, 1, 0, n));
      here.rememberDeck(deckId, [], String(n));
    }
    vi.useRealTimers();
    await settle();
    const labels = here.loadHistory(deckId).map((snap) => snap.label);
    expect([labels.length, labels[0], labels[11]]).toEqual([12, "14", "3"]);
  });
});

describe("tokens", () => {
  const services = () => import("./deckTokenStore");

  it("follow the account to another device", async () => {
    (await services()).saveDeckTokens(deckId, [token("treasure", 3)], true);
    await settle();
    anotherDevice();
    expect(await (await services()).openDeckTokens(deckId)).toEqual([token("treasure", 3)]);
  });

  it("end on the newest of several quick changes", async () => {
    const here = await services();
    await here.openDeckTokens(deckId);
    let first = true;
    db.before = async ({ method }) => {
      if (method === "POST" && first) {
        first = false;
        await settle();
      }
    };
    for (const n of [1, 2, 3]) here.saveDeckTokens(deckId, [token("treasure", n)], true);
    await settle();
    await settle();
    expect(db.rows("deck_extras")[0].tokens).toEqual([token("treasure", 3)]);
  });

  it("from an older version of the app are joined with the account's", async () => {
    localStorage.setItem(`deckapp.deckTokens.${deckId}`, JSON.stringify([token("clue")]));
    db.rows("deck_extras").push({ deck_id: deckId, parent_id: null, tokens: [token("food")] });
    expect((await (await services()).openDeckTokens(deckId)).map((t) => t.id)).toEqual(["clue", "food"]);
    expect((db.rows("deck_extras")[0].tokens as DeckToken[]).map((t) => t.id)).toEqual(["clue", "food"]);
  });

  it("are not sent for a visitor", async () => {
    (await services()).saveDeckTokens(deckId, [token("treasure")], false);
    await settle();
    expect(db.writes()).toEqual([]);
  });
});

describe("branch links", () => {
  const services = () => import("./deckBranches");
  const parentNode = () => ({ id: deckId, name: "Test deck", parentId: null, createdAt: "" });

  it("follow the account to another device, with the decks' current names", async () => {
    const branchId = seedDeck(db);
    await (await services()).saveBranch(USER_ID, { id: branchId, name: "Test deck branch" }, parentNode());
    expect(localStorage.getItem("deckapp-branches")).toBeNull();
    anotherDevice();
    db.rows("decks")[1].name = "Renamed";
    const there = await services();
    await there.openBranches(USER_ID);
    expect(there.branchTree(deckId).map((node) => node.name)).toEqual(["Test deck", "Renamed"]);
    expect(there.loadBranchParent(branchId)).toBe(deckId);
  });

  it("leave a deck's tokens alone", async () => {
    const branchId = seedDeck(db);
    db.rows("deck_extras").push({ deck_id: branchId, parent_id: null, tokens: [token("food")] });
    await (await services()).saveBranch(USER_ID, { id: branchId, name: "Branch" }, parentNode());
    expect(db.rows("deck_extras")).toEqual([{ deck_id: branchId, parent_id: deckId, tokens: [token("food")] }]);
  });

  it("made before are taken along, without decks that were deleted", async () => {
    const branchId = seedDeck(db);
    localStorage.setItem("deckapp-branches", JSON.stringify({
      [branchId]: deckId,
      gone: { id: "gone", name: "Deleted", parentId: deckId, createdAt: "" },
    }));
    const here = await services();
    await here.openBranches(USER_ID);
    expect(db.rows("deck_extras").map((row) => [row.deck_id, row.parent_id])).toEqual([[branchId, deckId]]);
    expect(here.branchTree(deckId).map((node) => node.id)).toEqual([deckId, branchId]);
  });

  it("stay in the browser when the account can't take them", async () => {
    withoutTables();
    const branchId = seedDeck(db);
    const here = await services();
    await here.saveBranch(USER_ID, { id: branchId, name: "Branch" }, parentNode());
    expect(here.hasBranches(deckId)).toBe(true);
    db.before = () => {};
    await here.openBranches(USER_ID);
    expect(db.rows("deck_extras")).toHaveLength(1);
  });
});
