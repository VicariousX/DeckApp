import { expect, it } from "vitest";
import { newColumn, type ComboLock } from "../combos";
import type { CommunityMark } from "../synergy/engine";
import { chainOf, kindsNamed, reachOf } from "./chain";
import { webGraph } from "./graph";

/** Marks (+ causes, - benefits from), then the rules text. */
const CARDS: Record<string, [string, string]> = {
  Kodama: ["+put-into-play", "Whenever another permanent you control enters, you may put a permanent card onto the battlefield."],
  Turf: ["+bounce", "When this land enters, return a land you control to its owner's hand."],
  Scute: ["+creature-tokens -landfall", "Landfall — Whenever a land you control enters, create a 1/1 green Insect creature token."],
  Avenger: ["+creature-tokens +plus1 -landfall", "When this creature enters, create a 0/1 green Plant creature token for each land you control.\nLandfall — Whenever a land you control enters, put a +1/+1 counter on each Plant creature you control."],
  Cobra: ["+mana-fixing -landfall", "Landfall — Whenever a land you control enters, add one mana of any color."],
  Tremors: ["+burn -etb", "Whenever a creature you control enters, this enchantment deals 1 damage to each opponent."],
  Cradle: ["+conditional-ramp -go-wide", "{T}: Add {G} for each creature you control."],
  Altar: ["+aristocrats +conditional-ramp", "Sacrifice a creature: Add {C}{C}."],
  Artist: ["+drain -aristocrats", "Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life."],
  Furnace: ["-aristocrats", "Whenever you sacrifice another permanent, you may pay {2}."],
  Amulet: ["-etb", "Whenever a permanent you control enters tapped, untap it."],
  Ballista: ["+x-spell", "{4}: Put a +1/+1 counter on this creature."],
  Dockside: ["+treasure +artifact-tokens", "When this creature enters, create X Treasure tokens."],
};
const card = (name: string) => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "Creature" });
const marks: CommunityMark[] = Object.entries(CARDS).flatMap(([key, [list]]) => list.split(" ").map((mark) => ({ key, mechanic: mark.slice(1), relation: mark[0] === "+" ? "cause" as const : "benefit" as const })));
const combo = (id: string, name: string, cards: string[], more: Partial<ComboLock> = {}): ComboLock => ({ id, name, kind: "combo", updated_at: "", columns: cards.map((item) => ({ ...newColumn(), cards: [card(item)] })), ...more });
const chain = (combos: ComboLock[], pool = Object.keys(CARDS), inDeck?: Set<string>, text = true) =>
  chainOf(webGraph(combos, inDeck).outcomes, pool.map(card), marks, (item) => (text ? CARDS[item.name][1] : undefined));
const read = (made: ReturnType<typeof chain>) => Object.fromEntries(made.payoffs.map((payoff) => [payoff.id.slice(2), [payoff.level, ...payoff.groups.map((group) => `${group.label}: ${group.cards.join(" ")}`), ...payoff.passes.map((pass) => `> ${pass.to.slice(2)}`)]]));

it("leads from a combo to the cards it helps, and on to what those help", () => {
  const made = chain([combo("l", "Infinite landfall", ["Kodama", "Turf"])]);
  expect(read(made)).toEqual({
    lands: [1, ": avenger amulet", "These make creatures: scute", "These make mana: cobra", "> creatures", "> mana"],
    creatures: [2, ": tremors", "Better with more creatures: cradle", "Can sacrifice them: altar", "> deaths", "> sacrifices", "> mana"],
    deaths: [3, ": artist"],
    sacrifices: [3, ": furnace"],
    mana: [3, ": ballista"],
  });
  expect([...reachOf(made, "l")].sort()).toEqual(["p:creatures", "p:deaths", "p:lands", "p:mana", "p:sacrifices"]);
});

it("puts a combo right before what it leads to, and lets two lead to the same", () => {
  const made = chain([combo("l", "Infinite landfall", ["Kodama", "Turf"]), combo("g", "Infinite Goblins", ["Dockside", "Turf"])]);
  expect([...made.sources].map(([id, { level, passes }]) => [id, level, ...passes.map((pass) => pass.chip)])).toEqual([["l", 0, "Lands entering"], ["g", 1, "Creatures entering"]]);
});

it("goes by the marks on a combo too, and not by what it only might do", () => {
  expect(Object.keys(read(chain([combo("x", "Loop", ["Kodama", "Turf"], { feeds: ["landfall"] })])))).toContain("lands");
  expect(chain([combo("x", "Infinite damage", ["Kodama", "Turf"]), combo("w", "Wins the game", ["Kodama", "Scute"])]).payoffs).toEqual([]);
  // Half of it is not in the deck, or it is no combo, or nobody is helped.
  expect(chain([combo("l", "Infinite landfall", ["Kodama", "Turf"])], ["Kodama"], new Set(["kodama"])).payoffs).toEqual([]);
  expect(chain([combo("l", "Infinite landfall", ["Kodama", "Turf"], { kind: "synergy" })]).payoffs).toEqual([]);
  expect(chain([combo("l", "Infinite landfall", ["Kodama", "Turf"])], ["Kodama", "Turf", "Dockside"]).payoffs).toEqual([]);
});

it("shows who is helped before the rules text is in, and adds the rest after", () => {
  expect(read(chain([combo("l", "Infinite landfall", ["Kodama", "Turf"])], undefined, undefined, false))).toEqual({ lands: [1, ": scute avenger cobra"] });
});

it("goes by all of what a combo is said to give, not by one word of it", () => {
  const said: [string, string][] = [
    ["Infinite artifact ETB", "artifacts"],
    ["Infinite artifact sacrifice triggers", "sacrifices"],
    ["Infinite creature sacrifice triggers", "deaths sacrifices"],
    ["Infinite Treasure tokens", "artifacts mana"],
    ["Infinite creature tokens", "creatures"],
    ["Infinite Goblins", "creatures"],
    ["Infinite ETB", "creatures"],
    ["Infinite mana lands you control that enter the battlefield untapped can produce", "mana"],
    ["Infinite untap of creatures you control", ""],
    ["Infinite +1/+1 counters on a creature", ""],
    ["Put all land cards from your library and graveyard onto the battlefield", "lands"],
    ["Draw the game", ""],
    ["Infinite mana, win the game", "mana"],
    ["Infinite draw triggers for target opponent", ""],
  ];
  expect(said.map(([name]) => [name, kindsNamed(name).join(" ")])).toEqual(said);
});

it("says when only some of the combos with a result give something", () => {
  const two = [combo("a", "Infinite creature tokens", ["Kodama", "Scute"], { payoffs: ["Infinite landfall triggers"] }), combo("b", "Infinite creature tokens", ["Kodama", "Dockside"])];
  expect([...chain(two).sources.values()][0].passes).toMatchObject([{ to: "p:lands", some: true }, { to: "p:creatures" }]);
});
