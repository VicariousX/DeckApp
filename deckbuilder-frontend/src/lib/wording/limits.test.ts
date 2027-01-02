import { expect, it } from "vitest";
import { limitsOf } from "./limits";

const short = (line: string, spell = false) => limitsOf(line, spell).map((limit) => limit.short);

it.each([
  ["{3}{W}, {T}: Put a +1/+1 counter on target creature. Activate only as a sorcery.", ["sorcery", "taps", "pay 4"]],
  ["Whenever you gain life, draw a card. This ability triggers only once each turn.", ["1 a turn"]],
  ["At the beginning of your upkeep, create a 1/1 white Spirit creature token.", ["1 a turn"]],
  ["Whenever another creature you control dies, you may pay {1}{B}. If you do, draw a card.", ["pay 2"]],
  ["{X}{R}, Discard a card: This creature deals X damage to any target.", ["pay X+1"]],
  ["{T}, Pay 1 life, Sacrifice this land: Search your library for a Forest card.", ["once", "taps", "1 life"]],
  ["Sacrifice a creature: Add {C}{C}.", []],
  ["Whenever a creature you control dies, each opponent loses 1 life.", []],
  ["{0}: Untap this artifact.", []],
  ["+1: Create a 1/1 green Elf Druid creature token.", ["sorcery"]],
  ['Enchanted creature has "{2}, {T}: Draw a card."', []],
  ["When this creature enters, draw a card. Then you may pay {2}. If you do, scry 1.", ["pay 2"]],
])("%s", (line, limits) => expect(short(line)).toEqual(limits));

it("says that a spell works once for each cast", () => {
  expect(short("Destroy target creature.", true)).toEqual(["once"]);
});

it("names the mana as it is printed", () => {
  expect(limitsOf("{3}{W}: Draw a card.")[0].says).toBe("Costs {3}{W} each time");
});
