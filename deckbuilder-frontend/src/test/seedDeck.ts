import { nextId, type FakeSupabase } from "./fakeSupabase";
import type { DeckBoard } from "../types/deck";

export const USER_ID = "11111111-1111-4111-8111-111111111111";

export function seedDeck(db: FakeSupabase) {
  const deckId = nextId();
  db.rows("decks").push({
    id: deckId,
    user_id: USER_ID,
    name: "Test deck",
    description: "",
    format: "commander",
    is_public: false,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    color_identity: [],
    colors_known: true,
    completed_at: null,
  });
  return deckId;
}

export function seedCard(
  db: FakeSupabase,
  deckId: string,
  name: string,
  extra: { quantity?: number; board?: DeckBoard; sort_order?: number; oracle_id?: string; tags?: string[] } = {}
) {
  const { tags = [], ...columns } = extra;
  const id = nextId();
  db.rows("deck_cards").push({
    id,
    deck_id: deckId,
    oracle_id: nextId(),
    scryfall_id: nextId(),
    name,
    type_line: "Artifact",
    mana_cost: null,
    cmc: 1,
    quantity: 1,
    board: "main",
    sort_order: db.rows("deck_cards").length,
    notes: null,
    color_identity: [],
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...columns,
  });
  for (const tag of tags) db.rows("deck_card_tags").push({ deck_card_id: id, tag_id: tag });
  return id;
}

export function seedTag(db: FakeSupabase, deckId: string, name: string) {
  const id = nextId();
  db.rows("deck_tags").push({
    id,
    deck_id: deckId,
    name,
    color: "#888888",
    profile_tag_id: null,
    created_at: "2026-12-01T00:00:00.000Z",
  });
  return id;
}

/** The saved deck in a form that is easy to compare: "2 Sol Ring @main #Ramp". */
export function savedList(db: FakeSupabase, deckId: string) {
  const tagName = new Map(db.rows("deck_tags").map((tag) => [tag.id, String(tag.name)]));
  return db
    .rows("deck_cards")
    .filter((card) => card.deck_id === deckId)
    .map((card) => {
      const tags = db
        .rows("deck_card_tags")
        .filter((link) => link.deck_card_id === card.id)
        .map((link) => ` #${tagName.get(link.tag_id)}`)
        .sort()
        .join("");
      return `${card.quantity} ${card.name} @${card.board}${tags}`;
    })
    .sort();
}
