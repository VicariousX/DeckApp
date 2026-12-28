import { describe, expect, it } from "vitest";
import { buildSimpleQuery, decodeSimpleState, encodeSimpleState, type SimpleState } from "./simpleQuery";
import { compileQuery } from "./localQuery";
import type { ScryfallCard } from "../../types/scryfallCard";

const EMPTY: SimpleState = {
  name: "", idColors: [], idLogic: "or", cardColors: [], cardLogic: "or", types: [], typeLogic: "or",
  isCommander: false, oracle: [], oracleLogic: "or", stats: [], mechanic: "", mechanics: [],
};
const query = (state: Partial<SimpleState>) => buildSimpleQuery({ ...EMPTY, ...state });
const card = (fields: Partial<ScryfallCard>) =>
  ({ id: "x", name: "Card", colors: [], color_identity: [], type_line: "", oracle_text: "", ...fields }) as ScryfallCard;
const matches = (state: Partial<SimpleState>, fields: Partial<ScryfallCard>) => compileQuery(query(state))!(card(fields));

describe("colors", () => {
  it("writes each choice the way Scryfall means it", () => {
    expect(query({ cardColors: ["B", "W", "U"], cardLogic: "and" })).toBe("c=WUB");
    expect(query({ cardColors: ["W", "U", "B"] })).toBe("(c:W OR c:U OR c:B)");
    expect(query({ idColors: ["W", "U", "B"], idLogic: "and" })).toBe("id=WUB");
    expect(query({ idColors: ["W", "U", "B"] })).toBe("id:WUB -id:c");
    expect(query({ idColors: ["W", "U", "B"], idLogic: "commander" })).toBe("id:WUB");
  });

  it("handles colorless", () => {
    expect(query({ cardColors: ["W", "C"] })).toBe("(c:W OR c:c)");
    expect(query({ cardColors: ["C"], cardLogic: "and" })).toBe("c:c");
    expect(query({ idColors: ["C"], idLogic: "and" })).toBe("id:c");
    expect(query({ idColors: ["W", "C"] })).toBe("id:W");
  });

  it("means the same when DeckApp filters the cards itself", () => {
    const colors = [[], ["W"], ["W", "B"], ["W", "B", "G"], ["G"]];
    const kept = (state: Partial<SimpleState>) => colors.filter((c) => matches(state, { colors: c, color_identity: c })).map((c) => c.join(""));
    expect(kept({ cardColors: ["W", "B"], cardLogic: "and" })).toEqual(["WB"]);
    expect(kept({ cardColors: ["W", "B"] })).toEqual(["W", "WB", "WBG"]);
    expect(kept({ idColors: ["W", "B"], idLogic: "and" })).toEqual(["WB"]);
    expect(kept({ idColors: ["W", "B"] })).toEqual(["W", "WB"]);
    expect(kept({ idColors: ["W", "B"], idLogic: "commander" })).toEqual(["", "W", "WB"]);
  });
});

describe("exclusions", () => {
  it("adds every excluded value as its own condition", () => {
    expect(
      query({
        name: "bolt", nameNot: true, idColors: ["W", "B"], idColorsNot: ["G", "C"], cardColorsNot: ["R"],
        types: ["Elf", "Goblin"], typesNot: ["Human"], notCommander: true, oracle: ["flying"], oracleNot: ["draw a card"],
        stats: [{ field: "mv", op: ">=", value: 5, not: true }], mechanics: ["tokens:cause", "-treasure:both"],
      })
    ).toBe(
      '-name:"bolt" id:WB -id:c -id>=G -id:c -c:R (t:elf OR t:goblin) -t:human -is:commander o:flying -o:"draw a card" -mv>=5 mech:tokens:cause -mech:treasure:both'
    );
  });

  it("leaves the cards out when DeckApp filters them itself", () => {
    expect(matches({ idColorsNot: ["G"] }, { color_identity: ["G", "W"] })).toBe(false);
    expect(matches({ idColorsNot: ["G"] }, { color_identity: ["W"] })).toBe(true);
    expect(matches({ cardColorsNot: ["C"] }, { colors: [] })).toBe(false);
    expect(matches({ typesNot: ["Human"] }, { type_line: "Creature — Human" })).toBe(false);
    expect(matches({ oracleNot: ["draw a card"] }, { oracle_text: "Draw a card." })).toBe(false);
    expect(matches({ name: "bolt", nameNot: true }, { name: "Lightning Bolt" })).toBe(false);
    expect(matches({ stats: [{ field: "mv", op: "=", value: 3, not: true }] }, { cmc: 3 })).toBe(false);
    expect(matches({ notCommander: true }, { type_line: "Legendary Creature — Elf" })).toBe(false);
  });

  it("survives the results link, and older links still open", () => {
    const state = { ...EMPTY, types: ["Elf"], typesNot: ["Human"] };
    expect(decodeSimpleState(encodeSimpleState(state))).toEqual(state);
    expect(buildSimpleQuery(decodeSimpleState(encodeSimpleState({ ...EMPTY, mechanic: "tokens", mechanics: undefined }))!)).toBe("mech:tokens");
  });
});

describe("local filter", () => {
  it("leaves what it cannot decide to Scryfall", () => {
    for (const q of ["c:green", "id:esper", '!"Lightning Bolt"', "o:/draw . card/", "o:~", "set:neo"]) {
      expect(compileQuery(q), q).toBeNull();
    }
  });

  it("reads excluded groups", () => {
    const match = compileQuery("-(t:elf or t:goblin)")!;
    expect(match(card({ type_line: "Creature — Elf" }))).toBe(false);
    expect(match(card({ type_line: "Creature — Bear" }))).toBe(true);
  });
});
