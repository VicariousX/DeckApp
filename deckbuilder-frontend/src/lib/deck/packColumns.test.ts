import { describe, expect, it } from "vitest";
import { packColumns } from "./packColumns";

const groups = [
  { key: "Creature", rows: 20 },
  { key: "Instant", rows: 3 },
  { key: "Sorcery", rows: 5 },
  { key: "Artifact", rows: 5 },
  { key: "Land", rows: 8 },
];
const keys = (columns: { key: string }[][]) => columns.map((column) => column.map((group) => group.key));

describe("packColumns", () => {
  it("gives each group its own column when they all fit", () => {
    expect(keys(packColumns(groups, 9))).toEqual([["Creature"], ["Instant"], ["Sorcery"], ["Artifact"], ["Land"]]);
  });
  it("puts the rest under the shortest columns", () => {
    expect(keys(packColumns(groups, 3))).toEqual([["Creature"], ["Instant", "Artifact"], ["Sorcery", "Land"]]);
  });
  it("keeps one column in order when only one fits", () => {
    expect(keys(packColumns(groups, 1))).toEqual([["Creature", "Instant", "Sorcery", "Artifact", "Land"]]);
  });
  it("copes with no groups", () => {
    expect(packColumns([], 3)).toEqual([]);
  });
});
