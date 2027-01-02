import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase } from "../test/fakeSupabase";
import { savedList, seedCard, seedDeck, seedTag, USER_ID } from "../test/seedDeck";
import type { Collection } from "../types/collection";

vi.mock("../lib/scryfallApi", () => ({ fetchCollectionByIds: async () => ({ cards: [], error: null }) }));

let db: FakeSupabase;

beforeEach(() => {
  db = new FakeSupabase();
  localStorage.clear();
  vi.stubGlobal("fetch", db.fetch);
  vi.resetModules();
});

const OFF = { status: 400, body: { code: "X", message: "No answer", details: null, hint: null } };
const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const prefs = () => db.rows("user_prefs")[0] as Record<string, unknown>;
const failing = (method: string, table: string) => {
  db.before = (request) => (request.method === method && request.table === table ? OFF : undefined);
};

describe("folders", () => {
  const library = () => import("./profileLibrary");
  const A = { id: "a", name: "Mine", parentId: null };
  const B = { id: "b", name: "Made here", parentId: null };

  it("keeps a folder made while the account can't be read, next to the ones it has", async () => {
    db.rows("user_prefs").push({ user_id: USER_ID, deck_folders: [A], deck_folder_assignments: { one: "a" }, list_layouts: {} });
    failing("GET", "user_prefs");
    const { hydrateProfileLibrary, persistProfileFolders } = await library();
    expect((await hydrateProfileLibrary(USER_ID)).folders).toEqual([]);
    persistProfileFolders(USER_ID, [B]);

    db.before = () => {};
    vi.resetModules();
    const again = await library();
    expect((await again.hydrateProfileLibrary(USER_ID)).folders).toEqual([A, B]);
    expect(prefs().deck_folders).toEqual([A, B]);
    expect(prefs().deck_folder_assignments).toEqual({ one: "a" });
  });

  it("does not undo what another device changed", async () => {
    db.rows("user_prefs").push({ user_id: USER_ID, deck_folders: [A], deck_folder_assignments: {}, list_layouts: {} });
    const { hydrateProfileLibrary, persistProfileAssignments } = await library();
    await hydrateProfileLibrary(USER_ID);
    Object.assign(prefs(), { deck_folders: [A, B], deck_folder_assignments: { two: "b" } });
    persistProfileAssignments(USER_ID, { one: "a" });
    await settle(450);
    expect(prefs().deck_folders).toEqual([A, B]);
    expect(prefs().deck_folder_assignments).toEqual({ one: "a", two: "b" });
  });

  it("saves the first folder of an account that has no saved row yet, but not after signing out", async () => {
    const { hydrateProfileLibrary, persistProfileFolders } = await library();
    const { supabase } = await import("../lib/supabaseClient");
    const session = vi.spyOn(supabase.auth, "getSession");
    session.mockResolvedValue({ data: { session: null }, error: null });
    await hydrateProfileLibrary(USER_ID);
    persistProfileFolders(USER_ID, [A]);
    await settle(450);
    expect(db.rows("user_prefs")).toEqual([]);

    session.mockResolvedValue({ data: { session: { user: { id: USER_ID } } }, error: null } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
    persistProfileFolders(USER_ID, [A, B]);
    await settle(450);
    expect(prefs().deck_folders).toEqual([A, B]);
  });

  it("sends a save that failed the next time", async () => {
    db.rows("user_prefs").push({ user_id: USER_ID, deck_folders: [A], deck_folder_assignments: {}, list_layouts: {} });
    const { hydrateProfileLibrary, persistProfileFolders } = await library();
    await hydrateProfileLibrary(USER_ID);
    failing("POST", "user_prefs");
    persistProfileFolders(USER_ID, []);
    await settle(450);
    expect(prefs().deck_folders).toEqual([A]);

    db.before = () => {};
    vi.resetModules();
    expect((await (await library()).hydrateProfileLibrary(USER_ID)).folders).toEqual([]);
    expect(prefs().deck_folders).toEqual([]);
  });
});

describe("the Explore feed", () => {
  const feed = () => import("./feedService");
  const mix = (id: string) => ({ id, name: id, tune: { mix: 45, colors: [], weights: {}, skipOwned: true, commander: true } });

  it("joins the account's copy when that could not be read at first", async () => {
    db.rows("user_prefs").push({ user_id: USER_ID, card_feed: { mix: 45, profiles: [mix("saved")], history: [{ oracleId: "x", name: "X", at: "2026-12-01" }], logs: {} } });
    failing("GET", "user_prefs");
    const { loadFeedBundle, saveFeedBundle } = await feed();
    const shown = await loadFeedBundle(USER_ID);
    expect((await saveFeedBundle(USER_ID, shown)).ok).toBe(false);

    db.before = () => {};
    const { ok, joined } = await saveFeedBundle(USER_ID, { ...shown, history: [{ oracleId: "y", name: "Y", at: "2026-12-02" }] });
    expect(ok).toBe(true);
    expect(joined?.profiles.map((profile) => profile.id)).toEqual(["saved"]);
    const held = prefs().card_feed as { profiles: unknown[]; history: { oracleId: string }[] };
    expect(held.profiles).toHaveLength(1);
    expect(held.history.map((row) => row.oracleId)).toEqual(["y", "x"]);
  });

  it("knows every card in the decks, past the first 1,000", async () => {
    const deckId = seedDeck(db);
    for (let i = 0; i < 1005; i += 1) seedCard(db, deckId, `Card ${i}`);
    const { owned } = await (await feed()).loadFeedSignal(USER_ID);
    expect(owned.size).toBe(1005);
  });
});

describe("copying a deck", () => {
  async function copied() {
    const deckId = seedDeck(db);
    const ramp = seedTag(db, deckId, "Ramp");
    seedCard(db, deckId, "Sol Ring", { tags: [ramp] });
    seedCard(db, deckId, "Forest", { quantity: 9, board: "side" });
    return { deckId, ...(await import("./deckService")) };
  }

  it("takes the cards, boards and tags along", async () => {
    const { deckId, cloneDeck } = await copied();
    const { deck } = await cloneDeck(deckId, USER_ID);
    expect(savedList(db, deck!.id)).toEqual(savedList(db, deckId));
    expect(savedList(db, deck!.id)).toEqual(["1 Sol Ring @main #Ramp", "9 Forest @side"]);
  });

  it("leaves no half copy behind when a write fails", async () => {
    const { deckId, cloneDeck } = await copied();
    failing("POST", "deck_cards");
    const { deck, error } = await cloneDeck(deckId, USER_ID);
    expect(deck).toBeNull();
    expect(error).toContain("No answer");
    expect(db.rows("decks")).toHaveLength(1);
  });
});

describe("collections", () => {
  const collections = () => import("./collectionService");

  it("does not add the starters again when the list can't be read", async () => {
    failing("GET", "collections");
    const { error } = await (await collections()).ensureStarterCollections(USER_ID);
    expect(error).toBe("No answer");
    expect(db.writes("collections")).toHaveLength(0);
  });

  it("can take out a card saved before Print specific was turned on", async () => {
    db.rows("collection_cards").push({ id: "row", collection_id: "c", oracle_id: "oracle", scryfall_id: "print", identity: "oracle", name: "Sol Ring", quantity: 2 });
    const collection = { id: "c", print_specific: true, quantity_counters: true } as Collection;
    await (await collections()).removeCardFromCollection(collection, { id: "print", oracle_id: "oracle" });
    expect(db.rows("collection_cards")[0].quantity).toBe(1);
  });
});

it("keeps an uploaded picture when the saved row can't be read", async () => {
  db.rows("user_card_art").push({ id: "1", user_id: USER_ID, oracle_id: "o", custom_front_path: "mine.png", preferred_scryfall_id: null });
  failing("GET", "user_card_art");
  const { upsertUserCardArt } = await import("./cardArtService");
  const { error } = await upsertUserCardArt(USER_ID, { oracle_id: "o", preferred_scryfall_id: "p" });
  expect(error).toBe("No answer");
  expect(db.rows("user_card_art")[0].custom_front_path).toBe("mine.png");
});

it("saves a deck's plan and its new cards without one dropping the other", async () => {
  db.rows("user_prefs").push({ user_id: USER_ID, search_targets: [] });
  const { prefTurn, readPref, writePref } = await import("./userPrefs");
  const add = (item: string) =>
    prefTurn(USER_ID, "search_targets", async () => {
      const read = await readPref(USER_ID, "search_targets");
      if (read.ok) await writePref(USER_ID, "search_targets", [...(read.value as string[]), item]);
    });
  await Promise.all([add("plan"), add("card")]);
  expect(prefs().search_targets).toEqual(["plan", "card"]);
});
