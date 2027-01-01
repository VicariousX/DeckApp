import { describe, expect, it } from "vitest";
import { newColumn, type ComboCard, type ComboLock } from "../combos";
import { areasOf, cardKey, drawn, hubKey, pathOf, webGraph, wrapName } from "./graph";
import { placeNew, tanglesIn, untangle } from "./layout";
import { nameSides } from "./names";
import { boxesOf, layoutInput, ringOf, wordScale } from "./view";

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "" });
const link = (id: string, kind: "combo" | "synergy", ...parts: string[][]): ComboLock => ({
  id, name: id, kind, updated_at: "",
  columns: parts.map((names, i) => ({ ...newColumn(), id: `${id}-${i}`, cards: names.map(card) })),
});

const goblins = [
  link("Infinite goblins", "combo", ["krenko"], ["staff"], ["prospector", "ashnod", "phyrexian", "bombardment"]),
  link("Infinite attackers", "combo", ["kiki"], ["conscripts", "felidar", "angel"]),
  link("Infinite mana", "combo", ["monolith"], ["rings"]),
  link("Infinite Snoops", "combo", ["recruiter"], ["snoop"], ["kiki"]),
  link("More goblins", "combo", ["krenko"], ["echoes"], ["mantle", "paruns"]),
  link("Damage", "synergy", ["krenko", "siege"], ["tremors", "purphoros"]),
  link("Draws", "synergy", ["krenko"], ["skullclamp"]),
  link("Stacks", "synergy", ["recruiter"], ["ringleader", "muxus"]),
  link("Haste", "synergy", ["krenko"], ["chieftain", "warchief", "greaves"]),
  link("Pings", "synergy", ["pashalik"], ["prospector", "ashnod"]),
  link("Attacks", "synergy", ["krenko"], ["coat", "animosity"]),
  link("Finds", "synergy", ["matron"], ["kiki"]),
];
const desktop = { w: 1100, h: 560 };

describe("the web's layout", () => {
  it.each([["desktop", desktop, false], ["phone", { w: 390, h: 520 }, true]] as const)("has no tangles on a %s", (_, stage, phone) => {
    const input = layoutInput(webGraph(goblins), stage, phone);
    // Time to spare, so a busy computer gives the same answer.
    const spots = untangle(input, 12000);
    expect(Object.keys(spots)).toHaveLength(input.nodes.length);
    expect(tanglesIn(input, spots)).toEqual({ crossings: 0, through: 0, overlaps: 0 });
  });

  it("gives the same picture for the same links", () => {
    const input = layoutInput(webGraph(goblins.slice(0, 4)), desktop, false);
    expect(untangle(input)).toEqual(untangle(input));
  });

  it("places new cards without moving the others", () => {
    const before = untangle(layoutInput(webGraph(goblins), desktop, false));
    const more = [...goblins, link("New", "synergy", ["krenko"], ["mimic"]), link("Apart", "combo", ["heliod"], ["ballista"])];
    const input = layoutInput(webGraph(more), desktop, false);
    const after = placeNew(input, before);
    for (const [id, spot] of Object.entries(before)) expect(after[id]).toEqual(spot);
    expect(after[cardKey("mimic")]).toBeTruthy();
    expect(tanglesIn(input, after).overlaps).toBe(0);
  });

  it("handles nothing at all", () => {
    expect(untangle(layoutInput(webGraph([]), desktop, false))).toEqual({});
  });
});

describe("the ring around a pick", () => {
  const graph = webGraph(goblins);
  it("puts a link in the middle with its interchangeable cards behind one fork", () => {
    const ring = ringOf(graph, { link: "Infinite goblins" }, false)!;
    expect(ring.spots[hubKey("Infinite goblins")]).toEqual({ x: 0, y: 0 });
    expect(Object.keys(ring.spots)).toHaveLength(8);
    expect(drawn(ring.outcomes[0], graph).gates).toMatchObject([{ op: "any", size: 4 }]);
  });
  it("puts a card in the middle with every partner once", () => {
    const ring = ringOf(graph, { card: "krenko" }, false)!;
    expect(ring.spots[cardKey("krenko")]).toEqual({ x: 0, y: 0 });
    expect(ring.spots[cardKey("siege")]).toBeUndefined();
    expect(ring.spots[cardKey("skullclamp")]).toBeTruthy();
  });
});

describe("combos with the same result", () => {
  const named = (id: string, name: string, ...parts: string[][]) => ({ ...link(id, "combo", ...parts), name });
  const mana = [
    named("one", "Infinite mana", ["basalt"], ["rings"]),
    named("two", "Infinite mana", ["basalt"], ["power"]),
    named("three", "infinite mana", ["druid"], ["vizier"]),
    { ...link("four", "synergy", ["druid"], ["rings"]), name: "Infinite mana" },
  ];

  it("share one label that still holds every one of them", () => {
    const graph = webGraph(mana);
    expect(graph.outcomes.map((outcome) => outcome.links.map((item) => item.id))).toEqual([["one", "two", "three"], ["four"]]);
    const { gates, lines } = drawn(graph.outcomes[0], graph);
    expect(gates.map((gate) => [gate.op, gate.cards.join()])).toEqual([["any", "basalt,rings,power,druid,vizier"], ["all", "basalt,rings,power"], ["any", "rings,power"], ["all", "druid,vizier"]]);
    expect(lines).toHaveLength(9);
    expect(webGraph(mana, undefined, false).outcomes).toHaveLength(4);
  });

  it.each([["desktop", desktop, false], ["phone", { w: 390, h: 520 }, true]] as const)("have no tangles on a %s", (_, stage, phone) => {
    const input = layoutInput(webGraph([...mana, ...goblins]), stage, phone);
    // Time to spare, so a busy computer gives the same answer.
    const spots = untangle(input, 12000);
    expect(Object.keys(spots)).toHaveLength(input.nodes.length);
    expect(tanglesIn(input, spots)).toEqual({ crossings: 0, through: 0, overlaps: 0 });
  });

  it("are shaded as one, with what belongs together inside", () => {
    const graph = webGraph(mana);
    const areas = areasOf(graph.outcomes[0], graph).map((area) => [area.op, area.cards.join()]);
    expect(areas).toEqual([[undefined, "basalt,rings,power,druid,vizier"], ["all", "basalt,rings,power"], ["any", "rings,power"], ["all", "druid,vizier"]]);
  });

  it("can be traced one at a time", () => {
    const graph = webGraph([...mana, named("five", "Infinite mana", ["druid"], ["vizier"], ["power"])]);
    const [result] = graph.outcomes;
    const on = (id: string) => [...pathOf(result, result.links.find((item) => item.id === id)!)].filter((key) => key.startsWith("c:") && !key.includes("|")).sort();
    expect(on("one")).toEqual(["c:basalt", "c:rings"]);
    expect(on("two")).toEqual(["c:basalt", "c:power"]);
    expect(on("three")).toEqual(["c:druid", "c:vizier"]);
    expect(on("five")).toEqual(["c:druid", "c:power", "c:vizier"]);
  });

  it("stand in one ring, for the result and for a card in several of them", () => {
    const graph = webGraph(mana);
    const ring = ringOf(graph, { result: "r:infinite mana" }, false)!;
    expect(Object.keys(ring.spots)).toHaveLength(10);
    const input = layoutInput(graph, desktop, false);
    const ids = new Set(Object.keys(ring.spots));
    expect(tanglesIn({ ...input, nodes: input.nodes.filter((node) => ids.has(node.id)) }, ring.spots).overlaps).toBe(0);
    const web = untangle(input);
    const kept = ringOf(graph, { result: "r:infinite mana" }, false, web)!;
    for (const [key, spot] of Object.entries(kept.spots)) expect(spot).toEqual(web[key]);
    expect(Object.keys(kept.spots)).toHaveLength(10);
    const beside = ringOf(graph, { card: "basalt" }, false)!;
    expect(beside.outcomes).toHaveLength(1);
    for (const line of drawn(beside.outcomes[0], graph).lines) expect([beside.spots[line.from], beside.spots[line.to]]).not.toContain(undefined);
  });
});

describe("the web's cards", () => {
  it("have their names where no line leaves", () => {
    const graph = webGraph([link("Ping", "combo", ["krenko"], ["tremors"])]);
    const cards = [...graph.cards.values()];
    const look = (y: number) => nameSides({
      cards, nodes: boxesOf(graph, false), lines: drawn(graph.outcomes[0], graph).lines, words: wordScale(false),
      spots: { [hubKey("Ping")]: { x: 0, y: 0 }, [cardKey("krenko")]: { x: 0, y: -y }, [cardKey("tremors")]: { x: 0, y } },
    });
    expect([...look(150)]).toEqual([["krenko", "above"], ["tremors", "below"]]);
  });
  it("shortens names, but not when two cards would read the same", () => {
    const graph = webGraph([link("x", "combo", ["Krenko, Mob Boss"], ["Krenko, Tin Street Kingpin"], ["Kiki-Jiki, Mirror Breaker"])]);
    expect([...graph.cards.values()].map((item) => item.short)).toEqual(["Krenko, Mob Boss", "Krenko, Tin Street Kingpin", "Kiki-Jiki"]);
    expect(wrapName("Sword of Feast and Famine")).toEqual(["Sword of Feast", "and Famine"]);
  });
  it("knows what a deck is missing", () => {
    const graph = webGraph(goblins, new Set(["krenko", "staff"]));
    expect(graph.links[0].ready).toBe(false);
    expect(graph.cards.get("staff")!.missing).toBe(false);
    expect(graph.cards.get("ashnod")!.missing).toBe(true);
  });
});

describe("a theme with many cards", () => {
  const names = (at: string, n: number) => Array.from({ length: n }, (_, i) => `${at}${i}`);
  const artifacts = link("Artifacts", "synergy", names("feeds", 40), names("gains", 16));

  it("still gets its cards apart", () => {
    const input = layoutInput(webGraph([artifacts]), desktop, false);
    expect(tanglesIn(input, untangle(input, 3500)).overlaps).toBeLessThanOrEqual(2);
  }, 15000);

  it("has room for them all when it is picked", () => {
    const graph = webGraph([artifacts]);
    const { spots } = ringOf(graph, { link: "Artifacts" }, false)!;
    expect(tanglesIn({ ...layoutInput(graph, desktop, false), lines: [] }, spots).overlaps).toBe(0);
  });

  it("only shows a deck the cards it has", () => {
    const [shown] = webGraph([artifacts], new Set(["feeds1", "feeds2", "gains3"])).links;
    expect(shown).toMatchObject({ ready: true, cards: ["feeds1", "feeds2", "gains3"] });
    expect(webGraph([artifacts], new Set(["feeds1"])).links[0].cards).toHaveLength(17);
  });
});
