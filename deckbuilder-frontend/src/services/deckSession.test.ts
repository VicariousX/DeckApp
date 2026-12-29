import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase, gate, type FakeRequest } from "../test/fakeSupabase";
import { savedList, seedCard, seedDeck, seedTag, USER_ID } from "../test/seedDeck";
import { addCards, cardKey, moveToBoard, placeBeside, setQuantity, toggleTag, type NewCard } from "../lib/deck/deckState";
import { DeckSession, deckSession } from "./deckSession";
import { addCardToDeck, fetchDeckDetail, takeCardFromDeck } from "./deckService";
import type { DeckBoard } from "../types/deck";

let db: FakeSupabase;
let deckId: string;
let session: DeckSession;

function card(name: string, quantity = 1, board: DeckBoard = "main"): NewCard {
  const code = [...name].map((letter) => letter.charCodeAt(0).toString(16)).join("").padStart(12, "0").slice(-12);
  const id = `00000000-0000-4000-8000-${code}`;
  return { oracle_id: id, scryfall_id: id, name, type_line: "Artifact", quantity, board, color_identity: [] };
}

function shown(from = session) {
  const names = new Map(from.getSnapshot().detail!.tags.map((tag) => [tag.id, tag.name]));
  return from.cards
    .map((row) => `${row.quantity} ${row.name} @${row.board}${(row.tag_ids ?? []).map((id) => ` #${names.get(id)}`).sort().join("")}`)
    .sort();
}

const saved = () => savedList(db, deckId);
const add = (...cards: NewCard[]) => session.edit((rows) => addCards(rows, deckId, cards));
const row = (name: string) => session.cards.find((item) => item.name === name)!;
const quantity = (name: string, value: number) => session.edit((rows) => setQuantity(rows, row(name).id, value));

async function open() {
  session = new DeckSession(deckId, null);
  session.open(USER_ID);
  await session.settled();
}

beforeEach(() => {
  db = new FakeSupabase();
  deckId = seedDeck(db);
  vi.stubGlobal("fetch", db.fetch);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("deck session", () => {
  it("sends a burst of quantity changes as few writes, in order", async () => {
    seedCard(db, deckId, "Island");
    await open();
    for (let i = 2; i <= 20; i += 1) quantity("Island", i);
    await session.settled();
    expect(saved()).toEqual(["20 Island @main"]);
    expect(db.writes("deck_cards").length).toBeLessThanOrEqual(2);
  });

  it("never sends two steps at once", async () => {
    await open();
    let busy = 0;
    let most = 0;
    db.before = async (request) => {
      if (request.table !== "deck_cards" || request.method === "GET") return;
      busy += 1;
      most = Math.max(most, busy);
      await new Promise((resolve) => setTimeout(resolve, 5));
      busy -= 1;
    };
    add(card("a"));
    await Promise.resolve();
    quantity("a", 3);
    add(card("b"));
    await session.settled();
    expect(most).toBe(1);
    expect(saved()).toEqual(["1 b @main", "3 a @main"]);
  });

  it("adds an edit made during a refresh to what changed elsewhere", async () => {
    const id = seedCard(db, deckId, "Island", { quantity: 2 });
    await open();
    db.rows("deck_cards").find((item) => item.id === id)!.quantity = 10;
    const hold = gate();
    db.before = (request) => (request.table === "decks" && request.method === "GET" ? hold.opened : undefined);
    session.refresh();
    quantity("Island", 3);
    add(card("a"));
    expect(shown()).toEqual(["1 a @main", "3 Island @main"]);
    hold.open();
    await session.settled();
    expect(shown()).toEqual(["1 a @main", "11 Island @main"]);
    expect(saved()).toEqual(shown());
  });

  it("joins a card that another device added first, and undo still finds it", async () => {
    await open();
    seedCard(db, deckId, "a", { oracle_id: card("a").oracle_id, quantity: 2 });
    add(card("a"));
    await session.settled();
    expect(saved()).toEqual(["3 a @main"]);
    session.undo();
    await session.settled();
    expect(saved()).toEqual(["2 a @main"]);
    session.redo();
    await session.settled();
    expect(saved()).toEqual(["3 a @main"]);
    expect(session.getSnapshot().problem).toBeNull();
  });

  it("does not bring back a card that another device removed", async () => {
    const id = seedCard(db, deckId, "Island");
    seedCard(db, deckId, "Swamp");
    await open();
    db.tables.deck_cards = db.rows("deck_cards").filter((item) => item.id !== id);
    session.edit((rows) => placeBeside(rows, row("Swamp").id, id, "before"));
    await session.settled();
    expect(saved()).toEqual(["1 Swamp @main"]);
    expect(shown()).toEqual(saved());
  });

  it("puts back only the edit the server refuses", async () => {
    seedCard(db, deckId, "Island");
    await open();
    db.before = (request) =>
      request.method === "POST" && request.table === "deck_cards"
        ? { status: 400, body: { code: "23514", message: "check failed", details: null, hint: null } }
        : undefined;
    add(card("a"));
    quantity("Island", 4);
    await session.settled();
    expect(shown()).toEqual(["4 Island @main"]);
    expect(saved()).toEqual(shown());
    expect(session.getSnapshot().problem).toContain("Could not add a: check failed");
  });

  it("does not add twice when only the answer to a write is lost", async () => {
    const id = seedCard(db, deckId, "Island");
    await open();
    let lose = true;
    db.after = (request) => {
      if (lose && request.method !== "GET" && request.table === "deck_cards") throw new TypeError("Failed to fetch");
    };
    quantity("Island", 2);
    add(card("a"));
    await session.settled();
    lose = false;
    expect(db.rows("deck_cards").find((item) => item.id === id)!.quantity).toBe(2);
    quantity("Island", 3);
    session.refresh();
    session.retryNow();
    await session.settled();
    expect(saved()).toEqual(["1 a @main", "3 Island @main"]);
  });

  it("says so while edits are unsaved, and stops once they are saved", async () => {
    await open();
    let down = true;
    db.before = () => {
      if (down) throw new TypeError("Failed to fetch");
    };
    add(card("a"));
    await session.settled();
    session.retryNow();
    await session.settled();
    expect(session.unsaved).toBe(true);
    expect(session.getSnapshot().problem).toMatch(/not saved yet/);
    down = false;
    session.retryNow();
    await session.settled();
    expect(session.unsaved).toBe(false);
    expect(session.getSnapshot().problem).toBeNull();
    expect(saved()).toEqual(["1 a @main"]);
  });

  it("saves an edit made after a refresh failed", async () => {
    seedCard(db, deckId, "Island");
    await open();
    db.before = () => ({ status: 500, body: { code: "XX000", message: "server error", details: null, hint: null } });
    session.refresh();
    await session.settled();
    expect(session.getSnapshot().problem).toBe("server error");
    db.before = () => {};
    quantity("Island", 2);
    await session.settled();
    expect(saved()).toEqual(["2 Island @main"]);
    expect(session.getSnapshot().problem).toBeNull();
  });

  it("drops everything belonging to one player when another signs in", async () => {
    seedCard(db, deckId, "Island");
    await open();
    const hold = gate();
    db.after = (request) => (request.method === "POST" && request.table === "deck_cards" ? hold.opened : undefined);
    add(card("a"));
    session.open("22222222-2222-4222-8222-222222222222");
    hold.open();
    await session.settled();
    expect(shown()).toEqual(["1 Island @main", "1 a @main"]);
    expect(saved()).toEqual(shown());
    expect(session.getSnapshot().canUndo).toBe(false);
  });

  it("creates a tag and uses it before the first write has gone out", async () => {
    seedCard(db, deckId, "Island");
    await open();
    const tag = session.createTag("Lands")!;
    session.edit((rows) => toggleTag(rows, row("Island").id, tag.id));
    session.renameTag(tag.id, "Mana");
    await session.settled();
    expect(saved()).toEqual(["1 Island @main #Mana"]);
    session.deleteTag(tag.id);
    await session.settled();
    expect(saved()).toEqual(["1 Island @main"]);
    expect(db.rows("deck_tags")).toEqual([]);
  });

  it("will not create two tags with the same name", async () => {
    seedTag(db, deckId, "Ramp");
    await open();
    expect(session.createTag("Ramp")).toBeNull();
    expect(session.getSnapshot().problem).toContain("already has a tag");
  });
});

describe("other screens", () => {
  it("read the deck with its latest edits, and their additions show on the open page", async () => {
    seedCard(db, deckId, "Island");
    session = deckSession(deckId);
    const stop = session.subscribe(() => {});
    session.open(USER_ID);
    await session.settled();
    quantity("Island", 5);
    const { detail } = await fetchDeckDetail(deckId);
    expect(detail!.cards[0].quantity).toBe(5);
    await addCardToDeck(deckId, card("a"));
    await session.settled();
    expect(shown()).toEqual(["1 a @main", "5 Island @main"]);
    stop();
  });

  it("take one copy at a time, maybeboard first, and leave other cards alone", async () => {
    const oracle_id = "00000000-0000-4000-8000-0000000000aa";
    seedCard(db, deckId, "Ponder", { oracle_id });
    seedCard(db, deckId, "Ponder", { oracle_id, board: "maybe", quantity: 2 });
    seedCard(db, deckId, "Island");
    await takeCardFromDeck(deckId, oracle_id);
    expect(saved()).toEqual(["1 Island @main", "1 Ponder @main", "1 Ponder @maybe"]);
    await takeCardFromDeck(deckId, oracle_id);
    expect(saved()).toEqual(["1 Island @main", "1 Ponder @main"]);
    await takeCardFromDeck(deckId, oracle_id);
    expect(saved()).toEqual(["1 Island @main"]);
  });

  it("takes several copies, from the board they went to first", async () => {
    const { oracle_id } = card("Ponder");
    await addCardToDeck(deckId, card("Ponder", 3));
    await addCardToDeck(deckId, card("Ponder", 2, "maybe"));
    await takeCardFromDeck(deckId, oracle_id, { board: "main" });
    expect(saved()).toEqual(["2 Ponder @main", "2 Ponder @maybe"]);
    await takeCardFromDeck(deckId, oracle_id, { board: "main", copies: 3 });
    expect(saved()).toEqual(["1 Ponder @maybe"]);
  });
});

describe("a bad connection", () => {
  it("keeps trying when a save landed unheard and was then undone", async () => {
    seedCard(db, deckId, "Island");
    await open();
    const lost = () => {
      throw new TypeError("Failed to fetch");
    };
    db.after = lost;
    quantity("Island", 3);
    await session.settled();
    expect(saved()).toEqual(["3 Island @main"]);
    session.undo();
    session.retryNow();
    await session.settled();
    expect(session.unsaved).toBe(true);
    db.after = () => {};
    session.retryNow();
    await session.settled();
    expect(shown()).toEqual(["1 Island @main"]);
    expect(saved()).toEqual(shown());
    expect(session.unsaved).toBe(false);
  });

  it("ends with the server holding exactly what is on screen", async () => {
    const boards: DeckBoard[] = ["commander", "main", "side", "maybe"];
    for (let seed = 1; seed <= 40; seed += 1) {
      let x = seed;
      const pick = (max: number) => {
        x = (x * 48271) % 2147483647;
        return x % max;
      };
      db = new FakeSupabase();
      deckId = seedDeck(db);
      vi.stubGlobal("fetch", db.fetch);
      seedTag(db, deckId, "Ramp");
      seedTag(db, deckId, "Draw");
      await open();
      let failing = true;
      const flaky = (request: FakeRequest) => {
        // The other reads are repeated by the Supabase client itself, which would only slow this down.
        const applies = request.method !== "GET" || request.table === "decks";
        if (failing && applies && pick(4) === 0) throw new TypeError("Failed to fetch");
      };
      db.before = flaky;
      db.after = flaky;

      // The same edits on a plain list, with no network, are the expected outcome.
      const expected = new Map<string, number>();
      for (let i = 0; i < 25; i += 1) {
        const target = session.cards[pick(session.cards.length || 1)];
        const kind = target ? pick(7) : 0;
        const board = boards[pick(4)];
        if (kind <= 1) add(card(`c${pick(5)}`, 1, board));
        else if (kind === 2) session.edit((rows) => setQuantity(rows, target.id, pick(4)));
        else if (kind === 3) session.edit((rows) => moveToBoard(rows, target.id, board));
        else if (kind === 4) session.undo();
        else if (kind === 5) session.redo();
        else session.edit((rows) => toggleTag(rows, target.id, session.getSnapshot().detail!.tags[pick(2)].id));
        expected.clear();
        for (const item of session.cards) expected.set(cardKey(item), item.quantity);
        if (pick(3) === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        if (pick(4) === 0) session.retryNow();
      }
      failing = false;
      session.retryNow();
      await session.settled();
      expect(new Map(session.cards.map((item) => [cardKey(item), item.quantity])), `seed ${seed}`).toEqual(expected);
      expect(saved(), `seed ${seed}`).toEqual(shown());
      expect(session.unsaved, `seed ${seed}`).toBe(false);
    }
  });
});
