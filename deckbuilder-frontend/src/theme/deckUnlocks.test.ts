import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import { FakeSupabase } from "../test/fakeSupabase";
import { seedCard, seedDeck, USER_ID } from "../test/seedDeck";
import type { DeckBoard } from "../types/deck";

const world = vi.hoisted(() => ({ banned: new Set<string>(), offline: false }));

vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchDeckFacts: async (cards: { oracle_id: string; name: string; color_identity: string[] | null }[]) =>
    world.offline
      ? { cards: [], error: "offline" }
      : {
          error: null,
          cards: cards.map((card) => ({
            id: card.oracle_id,
            oracle_id: card.oracle_id,
            name: card.name,
            type_line: card.name === "Plains" ? "Basic Land" : "Artifact",
            color_identity: card.color_identity ?? [],
            legalities: { commander: world.banned.has(card.name) ? "banned" : "legal", modern: "legal" },
          })),
        },
}));

import { claimThemes } from "./deckUnlocks";
import { THEMES, themesForIdentity } from "./themes";

const user = { id: USER_ID, email: "friend@example.com", user_metadata: {} } as unknown as User;
let db: FakeSupabase;

function card(deckId: string, name: string, colors: string[], quantity = 1, board: DeckBoard = "main") {
  const id = seedCard(db, deckId, name, { quantity, board });
  db.rows("deck_cards").find((row) => row.id === id)!.color_identity = colors;
}

/** A commander deck: one commander and basics up to the size asked for. */
function commanderDeck(colors: string[], size = 100) {
  const id = seedDeck(db);
  Object.assign(db.rows("decks").find((row) => row.id === id)!, { completed_at: "2026-12-02T00:00:00.000Z" });
  card(id, "Commander", colors, 1, "commander");
  card(id, "Plains", colors.slice(0, 1), size - 1);
  return { id, format: "commander" };
}

const stored = () => db.rows("profiles")[0].unlocked_themes as string[];
const earned = async (...decks: { id: string; format: string }[]) =>
  (await claimThemes(user, decks)).earned.map((item) => item.id);

beforeEach(() => {
  db = new FakeSupabase();
  db.rows("profiles").push({ id: USER_ID, display_name: "Friend", unlocked_themes: ["arcane"] });
  vi.stubGlobal("fetch", db.fetch);
  world.banned.clear();
  world.offline = false;
});

describe("the theme catalog", () => {
  it("gives every color combination one theme, and every House theme a reachable milestone", () => {
    const letters = ["W", "U", "B", "R", "G"];
    for (let mask = 0; mask < 32; mask += 1) {
      expect(themesForIdentity(letters.filter((_, index) => mask & (1 << index)))).toHaveLength(1);
    }
    const house = THEMES.filter((item) => item.group === "house");
    expect(house.map((item) => item.milestone)).toEqual([null, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 32]);
  });
});

describe("earning themes", () => {
  it("unlocks the theme in exactly the deck's colors, and saves them", async () => {
    expect(await earned(commanderDeck(["B", "W"]))).toEqual(["orzhov"]);
    expect(stored().sort()).toEqual(["arcane", "orzhov"]);
  });

  it("counts a colorless deck", async () => {
    expect(await earned(commanderDeck([]))).toEqual(["colorless"]);
  });

  it("keeps the theme locked for a deck that is not legal, and says why", async () => {
    const short = await claimThemes(user, [commanderDeck(["R"], 60)]);
    expect(short.earned).toEqual([]);
    expect(short.held[0].reason).toContain("Commander wants 100 cards. This deck has 60.");

    world.banned.add("Commander");
    expect((await claimThemes(user, [commanderDeck(["R"])])).held[0].reason).toContain("banned");
    expect(stored()).not.toContain("red");
  });

  it("does not count a short deck in a format with only a minimum size", async () => {
    const id = seedDeck(db);
    card(id, "Plains", ["W"], 59);
    expect(await earned({ id, format: "modern" })).toEqual([]);
    db.rows("deck_cards")[0].quantity = 60;
    expect(await earned({ id, format: "modern" })).toEqual(["white"]);
  });

  it("does not count Casual, or an empty deck", async () => {
    const id = seedDeck(db);
    expect(await claimThemes(user, [{ id, format: "modern" }])).toMatchObject({ earned: [], held: [] });
    card(id, "Plains", ["W"], 60);
    expect((await claimThemes(user, [{ id, format: "casual" }])).held[0].reason).toContain("Casual");
  });

  it("unlocks a House theme with every third color combination, not with a repeat", async () => {
    expect(await earned(commanderDeck(["W"]), commanderDeck(["U"]), commanderDeck(["U"]))).toEqual(["white", "blue"]);
    expect(await earned(commanderDeck(["B"]))).toEqual(["black", "aqua"]);
    expect(await earned(commanderDeck(["R"]), commanderDeck(["G"]), commanderDeck([]))).toEqual(["red", "green", "colorless", "dusk"]);
    expect(stored()).toContain("dusk");
  });

  it("ignores the maybeboard's colors", async () => {
    const id = seedDeck(db);
    card(id, "Plains", ["W"], 60);
    card(id, "Island", ["U"], 1, "maybe");
    expect(await earned({ id, format: "modern" })).toEqual(["white"]);
  });

  it("does not unlock what it could not check, and gets it on a later visit", async () => {
    commanderDeck(["U", "R"]);
    world.offline = true;
    const first = await claimThemes(user);
    expect(first.earned).toEqual([]);
    expect(first.held[0].reason).toContain("could not be checked");
    world.offline = false;
    expect((await claimThemes(user)).earned.map((item) => item.id)).toEqual(["izzet"]);
  });

  it("looks only at completed decks on its own, and never takes a theme back", async () => {
    const deck = commanderDeck(["G"]);
    db.rows("decks")[0].completed_at = null;
    expect((await claimThemes(user)).earned).toEqual([]);
    expect(await earned(deck)).toEqual(["green"]);
    db.rows("deck_cards").length = 0;
    await claimThemes(user);
    expect(stored()).toContain("green");
  });

  it("does not announce a theme that was not saved", async () => {
    const deck = commanderDeck(["G"]);
    db.before = (request) =>
      request.table === "profiles" && request.method === "PATCH" && (request.body as { unlocked_themes: string[] }).unlocked_themes.includes("green")
        ? { status: 500, body: { message: "down" } }
        : undefined;
    expect(await claimThemes(user, [deck])).toMatchObject({ unlocked: null, earned: [] });
  });
});
