import type { Collection } from "../types/collection";
import type { Deck, DeckBoard } from "../types/deck";
import type { Drawer } from "../types/drawer";
import {
  addCardToCollection,
} from "./collectionService";
import {
  addCardFromElsewhere,
} from "./deckService";
import {
  addOracleToDrawer,
} from "./drawerService";

export type GroupKind = "deck" | "drawer" | "collection";

export type CardIdentity = {
  oracleId: string;
  scryfallId?: string | null;
  name: string;
};

/** Add or increment membership in a group. */
export async function addToGroup(
  kind: GroupKind,
  groupId: string,
  card: CardIdentity,
  opts?: { board?: DeckBoard; collection?: Collection }
): Promise<{ error: string | null }> {
  if (kind === "deck") {
    const { error } = await addCardFromElsewhere(groupId, {
      oracle_id: card.oracleId,
      scryfall_id: card.scryfallId || card.oracleId,
      name: card.name,
      type_line: "",
      quantity: 1,
      board: opts?.board ?? "main",
    });
    return { error };
  }
  if (kind === "drawer") {
    return addOracleToDrawer(groupId, card.oracleId);
  }
  if (kind === "collection" && opts?.collection) {
    const { error } = await addCardToCollection(opts.collection, {
      id: card.scryfallId || card.oracleId,
      oracle_id: card.oracleId,
      name: card.name,
    });
    return { error };
  }
  return { error: "Unsupported group kind or missing context." };
}

export type { Deck, Drawer, Collection };
