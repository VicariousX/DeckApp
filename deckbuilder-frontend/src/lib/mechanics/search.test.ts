import { describe, expect, it } from "vitest";
import { MATCH_ALL, planSearch } from "./search";

const tokens = { id: "tokens", relation: undefined };
const treasure = { id: "treasure", relation: undefined };

describe("planSearch", () => {
  it("passes searches without marks through untouched", () => {
    for (const q of ['t:elf (c:g or c:w)', 'o:"mech:tokens"', "unfinished (t:elf"]) {
      expect(planSearch(q)).toEqual({ kind: "live", query: q, exclude: [] });
    }
  });

  it("takes excluded marks out of a normal search", () => {
    expect(planSearch("-mech:tokens t:elf")).toEqual({ kind: "live", query: "t:elf", exclude: [tokens] });
    expect(planSearch("-mech:tokens")).toEqual({ kind: "live", query: MATCH_ALL, exclude: [tokens] });
    expect(planSearch("t:elf -(mech:tokens or mech:treasure)")).toEqual({ kind: "live", query: "t:elf", exclude: [tokens, treasure] });
  });

  it("collects marks, in any order with exclusions", () => {
    expect(planSearch('-mech:treasure mech:tokens:cause o:"draw a card" -t:elf')).toEqual({
      kind: "collect",
      branches: [{ include: [{ id: "tokens", relation: "cause" }], exclude: [treasure], parts: ['o:"draw a card"', "-t:elf"] }],
    });
  });

  it("splits OR into alternatives", () => {
    expect(planSearch("(mech:tokens or t:elf) c:g")).toEqual({
      kind: "collect",
      branches: [
        { include: [tokens], exclude: [], parts: ["c:g"] },
        { include: [], exclude: [], parts: ["t:elf", "c:g"] },
      ],
    });
    expect(planSearch("mech:tokens (t:elf or t:goblin)")).toEqual({
      kind: "collect",
      branches: [{ include: [tokens], exclude: [], parts: ["(t:elf or t:goblin)"] }],
    });
    expect(planSearch("-(mech:tokens t:elf)")).toEqual({
      kind: "collect",
      branches: [
        { include: [], exclude: [tokens], parts: [] },
        { include: [], exclude: [], parts: ["-t:elf"] },
      ],
    });
  });

  it("explains what it cannot run", () => {
    expect(planSearch("mech:nope t:elf")).toEqual({ kind: "error", message: 'DeckApp has no mechanic called "nope".' });
    expect(planSearch("(mech:tokens").kind).toBe("error");
    expect(planSearch("mech:tokens or").kind).toBe("error");
  });
});
