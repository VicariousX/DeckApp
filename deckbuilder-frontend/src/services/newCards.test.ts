import { describe, expect, it } from "vitest";
import { countNewCard, newCardsIn, type NewCard } from "./newCards";

const card = (quantity: number, board: NewCard["board"] = "main"): NewCard => ({ oracle: "a", board, name: "Ponder", quantity });
const old = { kind: "deck", id: "d1", name: "An old hand-picked target" };

describe("new cards waiting for a deck", () => {
  it("adds copies up by card and board, and keeps what else is stored", () => {
    let list = countNewCard([old], "d1", card(1));
    list = countNewCard(list, "d1", card(2));
    list = countNewCard(list, "d1", card(1, "maybe"));
    list = countNewCard(list, "d2", card(4));
    expect(newCardsIn(list, "d1")).toEqual([card(3), card(1, "maybe")]);
    expect(newCardsIn(list, "d2")).toEqual([card(4)]);
    expect(list).toContainEqual(old);
  });

  it("forgets a card that was taken back out", () => {
    const list = countNewCard(countNewCard([old], "d1", card(1)), "d1", card(-1));
    expect(list).toEqual([old]);
    expect(countNewCard(null, "d1", card(-1))).toEqual([]);
  });
});
