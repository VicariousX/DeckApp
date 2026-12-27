import { describe, expect, it } from "vitest";
import type { DeckBoard, DeckCard } from "../../types/deck";
import {
  addCards,
  addTag,
  applyWrite,
  cardKey,
  changeBetween,
  mergeCards,
  moveToBoard,
  newTag,
  placeBeside,
  planWrites,
  removeTag,
  restoreCards,
  revertChange,
  setQuantity,
  toggleTag,
  type DeckState,
  type NewCard,
} from "./deckState";
import { sortCards } from "./boardHelpers";

const BOARDS: DeckBoard[] = ["commander", "main", "side", "maybe"];

function input(name: string, quantity = 1, board: DeckBoard = "main"): NewCard {
  return { oracle_id: name, scryfall_id: `print-${name}`, name, type_line: "", quantity, board };
}

function deck(...cards: NewCard[]) {
  return addCards([], "deck", cards);
}

function list(cards: DeckCard[]) {
  return cards.map((row) => `${row.quantity} ${row.name} @${row.board}`).sort();
}

function idOf(cards: DeckCard[], name: string, board: DeckBoard = "main") {
  return cards.find((row) => row.name === name && row.board === board)!.id;
}

describe("edits", () => {
  it("raises the quantity of a card already on that board", () => {
    expect(list(addCards(deck(input("a")), "deck", [input("a", 2), input("a", 1, "side")]))).toEqual(["1 a @side", "3 a @main"]);
  });

  it("joins the copy on the other board when moving, and keeps the tags of both", () => {
    let cards = deck(input("a", 2), input("a", 3, "side"));
    cards = toggleTag(toggleTag(cards, idOf(cards, "a"), "t1"), idOf(cards, "a", "side"), "t2");
    const moved = moveToBoard(cards, idOf(cards, "a"), "side");
    expect(list(moved)).toEqual(["5 a @side"]);
    expect(moved[0].tag_ids).toEqual(["t2", "t1"]);
  });

  it("places a card beside another", () => {
    const cards = deck(input("a"), input("b"), input("c"));
    const names = (rows: DeckCard[]) => sortCards(rows).map((row) => row.name).join("");
    expect(names(placeBeside(cards, idOf(cards, "a"), idOf(cards, "c"), "after"))).toBe("bca");
    expect(names(placeBeside(cards, idOf(cards, "c"), idOf(cards, "a"), "before"))).toBe("cab");
  });

  it("restores an older list without losing the tags of cards that stayed", () => {
    let cards = deck(input("a", 4), input("b"));
    cards = toggleTag(cards, idOf(cards, "a"), "t1");
    const restored = restoreCards(cards, "deck", [input("a", 1), input("c")]);
    expect(list(restored)).toEqual(["1 a @main", "1 c @main"]);
    expect(restored.find((row) => row.name === "a")!.tag_ids).toEqual(["t1"]);
  });
});

describe("merging", () => {
  const base = deck(input("a", 2), input("b"));
  const a = idOf(base, "a");
  const b = idOf(base, "b");

  it("adds up quantity changes made in two places", () => {
    expect(list(mergeCards(base, setQuantity(base, a, 3), setQuantity(base, a, 5)).cards)).toEqual(["1 b @main", "6 a @main"]);
  });

  it("keeps a card added here and one added elsewhere", () => {
    const { cards } = mergeCards(base, addCards(base, "deck", [input("c")]), addCards(base, "deck", [input("d")]));
    expect(list(cards)).toEqual(["1 b @main", "1 c @main", "1 d @main", "2 a @main"]);
  });

  it("uses the saved row when the same card was added in both places", () => {
    const mine = addCards(base, "deck", [input("c")]);
    const theirs = addCards(base, "deck", [input("c", 2)]);
    const { cards, aliases } = mergeCards(base, mine, theirs);
    expect(list(cards)).toContain("3 c @main");
    expect(aliases.get(idOf(mine, "c"))).toBe(idOf(theirs, "c"));
  });

  it("respects a removal from either side", () => {
    expect(list(mergeCards(base, setQuantity(base, a, 0), base).cards)).toEqual(["1 b @main"]);
    expect(list(mergeCards(base, base, setQuantity(base, b, 0)).cards)).toEqual(["2 a @main"]);
  });

  it("does not count a write twice when only its answer was lost", () => {
    const sent = setQuantity(base, a, 3);
    expect(list(mergeCards(base, setQuantity(sent, a, 4), sent, sent).cards)).toContain("4 a @main");
    expect(list(mergeCards(base, setQuantity(sent, a, 4), base, sent).cards)).toContain("4 a @main");
  });
});

describe("undo", () => {
  it("leaves a later change to another card alone", () => {
    const start = deck(input("a"), input("b"));
    const removed = setQuantity(start, idOf(start, "a"), 0);
    const later = setQuantity(removed, idOf(start, "b"), 7);
    const step = changeBetween(start, removed)!;
    expect(list(revertChange({ cards: later, tags: [] }, step).cards)).toEqual(["1 a @main", "7 b @main"]);
  });

  it("splits a card that had joined another copy", () => {
    const start = deck(input("a", 2), input("a", 3, "side"));
    const moved = moveToBoard(start, idOf(start, "a"), "side");
    const step = changeBetween(start, moved)!;
    expect(list(revertChange({ cards: moved, tags: [] }, step).cards)).toEqual(["2 a @main", "3 a @side"]);
  });
});

describe("planning writes", () => {
  /** Repeatable random numbers, so a failure can be run again. */
  function random(seed: number) {
    let x = seed;
    return (max: number) => {
      x = (x * 48271) % 2147483647;
      return x % max;
    };
  }

  function randomEdit(state: DeckState, pick: (max: number) => number): DeckState {
    const { cards, tags } = state;
    const row = cards[pick(cards.length || 1)];
    const board = BOARDS[pick(4)];
    switch (row ? pick(8) : 0) {
      case 0:
        return { tags, cards: addCards(cards, "deck", [input(`c${pick(5)}`, 1 + pick(3), board)]) };
      case 1:
        return { tags, cards: setQuantity(cards, row.id, pick(4)) };
      case 2:
      case 3:
        return { tags, cards: moveToBoard(cards, row.id, board) };
      case 4:
        return { tags, cards: placeBeside(cards, row.id, cards[pick(cards.length)].id, "after") };
      case 5:
        return tags.length ? { tags, cards: toggleTag(cards, row.id, tags[pick(tags.length)].id) } : state;
      case 6: {
        const name = `t${pick(4)}`;
        return tags.some((tag) => tag.name === name) ? state : addTag(state, newTag("deck", name));
      }
      default:
        return tags.length ? removeTag(state, tags[pick(tags.length)].id) : state;
    }
  }

  const plain = (state: DeckState) => ({
    tags: state.tags.map((tag) => `${tag.id} ${tag.name}`).sort(),
    cards: state.cards
      .map((row) => [row.id, cardKey(row), row.quantity, row.sort_order, [...(row.tag_ids ?? [])].sort().join()].join(" "))
      .sort(),
  });

  it("always reaches the screen's version without two rows sharing a slot", () => {
    for (let seed = 1; seed <= 400; seed += 1) {
      const pick = random(seed);
      let saved: DeckState = { cards: [], tags: [] };
      for (let i = 0; i < 12; i += 1) saved = randomEdit(saved, pick);
      let view = saved;
      for (let i = 0; i < 1 + pick(12); i += 1) view = randomEdit(view, pick);

      let server = saved;
      for (const write of planWrites(saved, view).flat()) {
        server = applyWrite(server, write);
        const slots = server.cards.map(cardKey);
        expect(new Set(slots).size, `seed ${seed}`).toBe(slots.length);
      }
      expect(plain(server), `seed ${seed}`).toEqual(plain(view));
      expect(planWrites(server, view), `seed ${seed}`).toEqual([]);
    }
  });

  it("lets two copies of a card trade boards", () => {
    const cards = deck(input("a", 1), input("a", 2, "side"));
    const [x, y] = cards;
    const view = { tags: [], cards: [{ ...x, board: y.board }, { ...y, board: x.board }] };
    const end = planWrites({ tags: [], cards }, view).flat().reduce(applyWrite, { tags: [], cards } as DeckState);
    expect(list(end.cards)).toEqual(["1 a @side", "2 a @main"]);
  });
});
