export type DeckBoard = "main" | "side" | "maybe" | "commander";

export type Deck = {
  id: string;
  user_id: string;
  name: string;
  description: string;
  format: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  /** WUBRG. Commanders when the deck has any, otherwise every card. */
  color_identity?: string[];
  /** True once color_identity has been computed, including colorless. */
  colors_known?: boolean;
  /** Set when the owner marks the deck finished. Cleared by a list edit. */
  completed_at?: string | null;
};

export type DeckTag = {
  id: string;
  deck_id: string;
  name: string;
  color: string;
  created_at: string;
  /** Set when this row is the deck's copy of a profile tag. */
  profile_tag_id?: string | null;
};

export type DeckCard = {
  id: string;
  deck_id: string;
  oracle_id: string;
  scryfall_id: string;
  name: string;
  type_line: string;
  mana_cost: string | null;
  cmc: number | null;
  quantity: number;
  board: DeckBoard;
  /** Display order within a board (lower first). */
  sort_order: number;
  notes: string | null;
  /** Null until the printing's identity has been stored. */
  color_identity?: string[] | null;
  created_at: string;
  updated_at: string;
  /** Populated when loading deck detail */
  tag_ids?: string[];
};

export type DeckDetail = {
  deck: Deck;
  cards: DeckCard[];
  tags: DeckTag[];
};

export type CreateDeckInput = {
  name: string;
  description?: string;
  format?: string;
  is_public?: boolean;
};

export type AddDeckCardInput = {
  oracle_id: string;
  scryfall_id: string;
  name: string;
  type_line: string;
  mana_cost?: string | null;
  cmc?: number | null;
  quantity?: number;
  board?: DeckBoard;
  color_identity?: string[] | null;
};
