import { expect, it } from "vitest";
import { boardDropId, parseDropId } from "./ImageDeckDnd";

it("reads a place on the drag bar as the place on the page it stands for", () => {
  expect(parseDropId(`bar:${boardDropId("commander")}`)).toEqual({ kind: "board", board: "commander" });
  expect(parseDropId(boardDropId("commander"))).toEqual({ kind: "board", board: "commander" });
});
