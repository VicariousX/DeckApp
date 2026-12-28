import type { DeckBoard } from "../types/deck";

export const BOARD_SHORT: Record<DeckBoard, string> = {
  commander: "Cmd",
  main: "Main",
  side: "Side",
  maybe: "Maybe",
};

export const BOARD_ORDER: DeckBoard[] = ["main", "side", "maybe", "commander"];
