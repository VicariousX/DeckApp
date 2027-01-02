import { describe, expect, it } from "vitest";
import { newColumn, type ComboLock } from "./combos";
import { dealtIds, isMutual, joinTheme, suggestFor, takeApart, takeOutOf, takenOutOf, type Settled } from "./suggest";
import type { CommunityMark } from "./synergy/engine";
import { withTaken, type TakenOut } from "./takenOut";
import { NO_TASTE, leftOut, type Taste } from "./taste";

/** Marks as they are on these cards: + causes it, - benefits from it. */
const DECK: Record<string, [string, string]> = {
  Krenko: ["Legendary Creature — Goblin Warrior", "+creature-tokens -goblins"],
  Pashalik: ["Legendary Creature — Goblin Warrior", "+creature-tokens +sacrifice -dies -goblins"],
  Tremors: ["Enchantment", "+burn -etb"],
  Altar: ["Artifact", "+sacrifice +aristocrats +ramp"],
  Skullclamp: ["Artifact — Equipment", "+equipment +draw -dies"],
  Bolt: ["Instant", "+burn"],
  Mountain: ["Basic Land — Mountain", "+ramp"],
};
const piece = (name: string) => ({ cmc: name.length, card: { id: name, oracle_id: name.toLowerCase(), scryfall_id: name, name, type_line: DECK[name][0] } });
const marks: CommunityMark[] = Object.entries(DECK).flatMap(([name, [, list]]) =>
  list.split(" ").map((mark) => ({ key: name.toLowerCase(), mechanic: mark.slice(1), relation: mark[0] === "+" ? "cause" as const : "benefit" as const }))
);
const find = (mine: ComboLock[] = [], settled: Settled = {}, names = Object.keys(DECK)) =>
  Object.fromEntries(suggestFor(names.map(piece), marks, mine, settled).map((item) => [item.id, item.combo.columns.map((part) => part.cards.map((card) => card.name).sort().join(" "))]));

describe("a card taken out of a suggestion", () => {
  const suggest = (out: TakenOut[]) => suggestFor(Object.keys(DECK).map(piece), marks, [], {}, {}, undefined, out);
  const ids = (item: ReturnType<typeof suggest>[number]) => item.combo.columns.flatMap((part) => part.cards.map((card) => card.name)).sort();

  it("leaves that theme and stays in the others", () => {
    const etb = suggest([]).find((item) => item.id === "etb")!;
    const out = takeOutOf(etb, "krenko");
    expect(out).toEqual({ card: "krenko", theme: "etb", side: "cause", beside: ["tremors"] });
    const after = suggest([out]);
    expect(ids(after.find((item) => item.id === "etb")!)).toEqual(["Pashalik", "Tremors"]);
    expect(ids(after.find((item) => item.id === "goblins")!)).toEqual(["Krenko", "Pashalik"]);
    expect(takenOutOf(after.find((item) => item.id === "etb")!, out)).toBe(true);
  });

  it("is no longer one of two that help each other, and its themes stay", () => {
    const [loop] = suggest([]);
    expect(isMutual(loop)).toBe(true);
    const out = takeOutOf(loop, "altar");
    expect(out).toEqual({ card: "altar", theme: "loop", side: "loop", beside: ["pashalik"] });
    const after = suggest([out]);
    expect(after.some(isMutual)).toBe(false);
    expect(ids(after.find((item) => item.id === "death")!)).toContain("Altar");
  });

  it("adds up over several loops, and not for a theme", () => {
    const loop = (beside: string): TakenOut => ({ card: "a", theme: "loop", side: "loop", beside: [beside] });
    expect(withTaken([loop("b")], loop("c"))).toEqual([{ ...loop("c"), beside: ["c", "b"] }]);
    const etb = (beside: string): TakenOut => ({ card: "a", theme: "etb", side: "cause", beside: [beside] });
    expect(withTaken([loop("b"), etb("b")], etb("c"))).toEqual([loop("b"), etb("c")]);
  });
});

describe("two cards taken apart", () => {
  const suggest = (out: TakenOut[]) => suggestFor(Object.keys(DECK).map(piece), marks, [], {}, {}, undefined, out);
  const in_ = (list: ReturnType<typeof suggest>, id: string) => list.find((item) => item.id === id);

  it("no longer come up", () => {
    const death = in_(suggest([]), "death")!;
    expect(death.combo.links).toBeUndefined();
    const apart = takeApart(death, "altar", "skullclamp");
    expect(apart).toEqual({ card: "altar", theme: "apart:death", side: "cause", beside: ["skullclamp"] });
    // The pair that is left is the loop's, so it isn't said twice.
    expect(in_(suggest([apart]), "death")).toBeUndefined();
    expect(takenOutOf(death, apart)).toBe(true);
  });

  it("leave only that pair out where both have others", () => {
    const names = ["Krenko", "Pashalik", "Tremors", "Shocker"];
    const extra = [...marks, { key: "shocker", mechanic: "etb", relation: "benefit" as const }];
    const pieces = names.map((name) => (name === "Shocker" ? { cmc: 1, card: { id: name, oracle_id: "shocker", scryfall_id: name, name, type_line: "Enchantment" } } : piece(name)));
    const found = (out: TakenOut[]) => suggestFor(pieces, extra, [], {}, {}, undefined, out).find((item) => item.id === "etb")!;
    const after = found([takeApart(found([]), "krenko", "tremors")]);
    expect(after.combo.links).toHaveLength(3);
    expect(after.combo.links).not.toContainEqual({ a: "krenko", b: "tremors" });
  });

  it("leave out what the text contradicts, and keep it out of a link they join", () => {
    const denies = (from: string, to: string, theme: string) => theme === "etb" && from === "krenko" && to === "tremors";
    const found = suggestFor(["Krenko", "Tremors"].map(piece), marks, [], {}, {}, { agrees: () => false, denies });
    expect(found.find((item) => item.id === "etb")).toBeUndefined();
    const all = suggestFor(["Krenko", "Pashalik", "Tremors"].map(piece), marks).find((item) => item.id === "etb")!.combo;
    const own = { ...all, id: "own", columns: all.columns.map((part, i) => (i ? part : { ...part, cards: part.cards.filter((card) => card.name !== "Krenko") })) };
    expect(joinTheme(own, { ...all, links: [{ a: "pashalik", b: "tremors" }] }).links).toEqual([{ a: "pashalik", b: "tremors" }]);
    expect(joinTheme(own, all).links).toBeUndefined();
    const cut = { ...own, links: [] };
    expect(joinTheme(cut, all).links).toEqual([{ a: "krenko", b: "tremors" }]);
  });

  it("add up, and end a loop of two", () => {
    const one: TakenOut = { card: "a", theme: "apart:etb", side: "cause", beside: ["b"] };
    expect(withTaken([one], { ...one, beside: ["c"] })).toEqual([{ ...one, beside: ["c", "b"] }]);
    const [loop] = suggest([]);
    const [a, b] = loop.combo.columns.map((part) => part.cards[0].oracle_id);
    expect(suggest([takeApart(loop, a, b)]).some(isMutual)).toBe(false);
  });
});

describe("learning from earlier suggestions", () => {
  const order = (taste: Partial<Taste> = {}, out: TakenOut[] = [], pieces = Object.keys(DECK).map(piece), all = marks) =>
    suggestFor(pieces, all, [], {}, {}, undefined, out, { ...NO_TASTE, ...taste }).filter((item) => !isMutual(item));

  it("puts a theme last that was hidden in two decks, unless it was kept", () => {
    const [first] = order();
    expect(order({ hidden: { [first.id]: 2 } }).at(-1)).toMatchObject({ id: first.id, hiddenIn: 2 });
    expect(order({ hidden: { [first.id]: 2 }, kept: new Set([first.id]) }).find((item) => item.id === first.id)!.hiddenIn).toBeUndefined();
  });

  it("puts cards last that are there for the same mark as two that were taken out", () => {
    const names = ["Maker", "Tremors", "A", "B", "C"];
    const pieces = names.map((name, i) => ({ cmc: i, card: { id: name, oracle_id: name.toLowerCase(), scryfall_id: name, name, type_line: "Enchantment" } }));
    const mark = (key: string, mechanic: string, relation: "cause" | "benefit") => ({ key, mechanic, relation });
    const all = [mark("maker", "creature-tokens", "cause"), mark("tremors", "creature-tokens", "benefit"), ...["a", "b", "c"].map((key) => mark(key, "etb", "benefit"))];
    const sides = (out: TakenOut[]) => order({}, out, pieces, all).find((item) => item.id === "etb")!.combo.columns[1].cards.map((card) => card.name);
    const gone = (card: string): TakenOut => ({ card, theme: "etb", side: "benefit", beside: [] });
    expect(sides([gone("b")])).toEqual(["Tremors", "A", "C"]);
    const late = order({ dropped: { etb: ["tremors"] } }, [], pieces, all).find((item) => item.id === "etb")!;
    expect(late.combo.columns[1].cards.at(-1)!.name).toBe("Tremors");
    const other = [{ ...pieces[1], cmc: 9 }, ...pieces.filter((_, i) => i !== 1)];
    expect(order({}, [gone("a"), gone("b")], other, all).find((item) => item.id === "etb")!.combo.columns[1].cards.map((card) => card.name)).toEqual(["Tremors", "C"]);
  });

  it("knows which cards were left out when a suggestion was changed", () => {
    const [first] = order();
    const made = { ...first.combo, columns: first.combo.columns.map((part, i) => (i ? part : { ...part, cards: part.cards.slice(1) })) };
    expect(leftOut(first.combo, made)).toEqual([first.combo.columns[0].cards[0].oracle_id]);
    expect(leftOut(first.combo, first.combo)).toEqual([]);
  });
});

describe("synergies suggested by card marks", () => {
  it("puts what causes something beside what benefits from it, also under related marks", () => {
    const found = find();
    expect(found.etb).toEqual(["Krenko Pashalik", "Tremors"]);
    expect(found.death).toEqual(["Altar", "Pashalik Skullclamp"]);
    expect(found.goblins).toEqual(["Krenko", "Pashalik"]);
    // Damage has causes only, so nothing gains from it.
    expect(Object.keys(found)).not.toContain("burn");
  });

  it("puts two cards that feed each other first, as a synergy and not a combo", () => {
    const [first] = suggestFor(Object.keys(DECK).map(piece), marks);
    expect(first.combo).toMatchObject({ kind: "synergy", name: "Help each other" });
    expect(first.combo.columns.flatMap((part) => part.cards.map((card) => card.name)).sort()).toEqual(["Altar", "Pashalik"]);
    expect(first.why.altar).toBe("Creatures dying");
  });

  it("puts links the cards' text bears out first, and still shows the rest", () => {
    const names = Object.keys(DECK);
    const order = (agrees?: (from: string, to: string) => boolean) => suggestFor(names.map(piece), marks, [], {}, {}, agrees && { agrees });
    const plain = order().filter((item) => !item.id.startsWith("loop-")).map((item) => item.id);
    const last = plain.at(-1)!;
    const pairs = order().find((item) => item.id === last)!.combo.columns.map((part) => part.cards.at(-1)!.oracle_id);
    const sorted = order((from, to) => from === pairs[0] && to === pairs[1]);
    const ids = sorted.filter((item) => !item.id.startsWith("loop-")).map((item) => item.id);
    expect(plain.length).toBeGreaterThan(1);
    expect(ids.indexOf(last)).toBeLessThan(plain.indexOf(last));
    expect([...ids].sort()).toEqual([...plain].sort());
    expect(sorted.find((item) => item.id === last)!.combo.columns.map((part) => part.cards[0].oracle_id)).toEqual(pairs);
  });

  it("leaves out pairs that are already linked", () => {
    const link: ComboLock = {
      id: "x", name: "Pings", updated_at: "",
      columns: [["Krenko"], ["Tremors"]].map((names) => ({ ...newColumn(), cards: names.map((name) => piece(name).card) })),
    };
    expect(find([link]).etb).toEqual(["Pashalik", "Tremors"]);
  });

  it("brings a settled one back only for cards that were not in it", () => {
    const settled = { etb: ["krenko", "tremors"] };
    expect(find([], settled, ["Krenko", "Tremors", "Bolt"]).etb).toBeUndefined();
    expect(find([], settled).etb).toEqual(["Pashalik", "Tremors"]);
  });

  it("only offers help a card can use", () => {
    const made = (name: string, type_line: string, list: string) => ({ piece: { cmc: 1, card: { ...piece("Bolt").card, id: name, oracle_id: name, name, type_line } }, list });
    const deck = [
      made("cradle", "Legendary Land", "-go-wide"),
      made("dockside", "Creature — Goblin Pirate", "+treasure +artifact-tokens"),
      made("krenko", "Creature — Goblin", "+creature-tokens"),
      made("artist", "Creature — Vampire", "-dies"),
      made("petal", "Artifact", "+sacrifice"),
      made("mogg", "Creature — Goblin", "+sacrifice"),
      made("puresteel", "Creature — Human", "-equipment"),
      made("rancor", "Enchantment — Aura", "+aura"),
      made("sword", "Artifact — Equipment", "+equipment"),
      made("cobra", "Creature — Snake", "-landfall"),
      made("solemn", "Artifact Creature — Golem", "-own-death"),
      made("spellbomb", "Artifact", "-own-death"),
      made("altar", "Artifact", "+sacrifice +aristocrats"),
      made("omen", "Enchantment", "+lands-matter"),
      made("cultivate", "Sorcery", "+landfall"),
    ];
    const marks = deck.flatMap(({ piece, list }) => list.split(" ").map((mark) => ({ key: piece.card.id, mechanic: mark.slice(1), relation: mark[0] === "+" ? "cause" as const : "benefit" as const })));
    const found = suggestFor(deck.map((item) => item.piece), marks).map((item) => item.combo.columns.map((part) => part.cards.map((card) => card.name).join(" ")).join(" > "));
    expect(found.sort()).toEqual(["altar > solemn", "altar mogg > artist", "cultivate > cobra", "krenko > altar", "krenko > cradle", "sword > puresteel"]);
  });

  it("puts what doubles a trigger beside the cards that have it", () => {
    const made = (name: string, type_line: string, list: string) => ({ piece: { cmc: 1, card: { ...piece("Bolt").card, id: name, oracle_id: name, name, type_line } }, list });
    const deck = [made("teysa", "Creature", "+own-death -dies -aristocrats"), made("solemn", "Artifact Creature", "-own-death -enters-ability"), made("artist", "Creature", "-dies"), made("panharmonicon", "Artifact", "+enters-ability -etb"), made("tremors", "Enchantment", "-etb")];
    const marks = deck.flatMap(({ piece, list }) => list.split(" ").map((mark) => ({ key: piece.card.id, mechanic: mark.slice(1), relation: mark[0] === "+" ? "cause" as const : "benefit" as const })));
    const found = suggestFor(deck.map((item) => item.piece), marks).map((item) => item.combo.columns.map((part) => part.cards.map((card) => card.name).join(" ")).join(" > "));
    expect(found.sort()).toEqual(["panharmonicon > solemn tremors", "teysa > artist solemn"]);
  });

  it("goes by who a mark is about", () => {
    const made = (name: string, type_line: string) => ({ cmc: 1, card: { ...piece("Bolt").card, id: name, oracle_id: name, name, type_line } });
    const deck = [made("bird", "Creature — Bird"), made("wings", "Enchantment — Aura"), made("thief", "Creature — Rogue"), made("maker", "Sorcery"), made("warden", "Creature — Cleric"), made("dwarf", "Creature — Dwarf")];
    const marks: CommunityMark[] = [
      { key: "bird", mechanic: "flying", relation: "cause", gives: "itself" },
      { key: "wings", mechanic: "flying", relation: "cause" },
      { key: "thief", mechanic: "connect", relation: "benefit" },
      { key: "maker", mechanic: "creature-tokens", relation: "cause" },
      { key: "warden", mechanic: "etb", relation: "benefit" },
      { key: "dwarf", mechanic: "etb", relation: "benefit", watches: "Dwarf" },
    ];
    const found = suggestFor(deck, marks).map((item) => item.combo.columns.map((part) => part.cards.map((card) => card.name).join(" ")).join(" > "));
    expect(found.sort()).toEqual(["maker > warden", "wings > thief"]);
  });

  const made = (name: string, type_line = "Creature") => ({ cmc: 1, card: { ...piece("Bolt").card, id: name, oracle_id: name, name, type_line } });
  const marked = (key: string, causes: string, benefits: string): CommunityMark[] => [
    ...causes.split(" ").filter(Boolean).map((mechanic) => ({ key, mechanic, relation: "cause" as const })),
    ...benefits.split(" ").filter(Boolean).map((mechanic) => ({ key, mechanic, relation: "benefit" as const })),
  ];
  const sides = (item: { combo: ComboLock }) => item.combo.columns.map((part) => part.cards.map((card) => card.name).sort().join(" ")).sort().join(" > ");

  it("links through the marks that tell apart what wider ones joined", () => {
    const pairs: [string, [string, string, string], [string, string, string]][] = [
      ["untapping helps a tap ability", ["untapper", "tap-untap", ""], ["tapper", "", "tap-ability"]],
      ["a pump helps what uses power", ["pump", "team-pump", ""], ["counts", "", "big-power"]],
      ["setting up the top helps playing it", ["tutor", "top-set", ""], ["plays", "topdeck", ""]],
      ["a doubler helps an attack trigger", ["doubler", "attack-again", ""], ["attacker", "", "attackers"]],
      ["losing life helps what waits for it", ["payer", "pay-life", ""], ["waits", "", "low-life"]],
      ["a sacrificed artifact is an artifact in the graveyard", ["maker", "treasure", ""], ["watcher", "", "artifact-dies"]],
    ];
    for (const [why, from, to] of pairs) {
      const found = suggestFor([made(from[0]), made(to[0])], [...marked(...from), ...marked(...to)]).map((item) => item.combo.columns.map((part) => part.cards[0].name).join(" > "));
      expect(found, why).toContain(`${from[0]} > ${to[0]}`);
    }
    // Digging past the top card doesn't use what was set up, and a doubler is no attacker.
    expect(suggestFor([made("tutor"), made("digger")], [...marked("tutor", "top-set", ""), ...marked("digger", "dig", "")])).toEqual([]);
  });

  it("joins cards that help the same others in one suggestion, and deals with each of them", () => {
    const names = ["food1", "food2", "food3", "life1", "life2"];
    const all = names.flatMap((name) => (name.startsWith("food") ? marked(name, "creature-tokens", "lifegain") : marked(name, "lifegain", "etb")));
    const deck = names.map((name) => made(name));
    const loops = suggestFor(deck, all).filter(isMutual);
    expect(loops.map(sides)).toEqual(["food1 food2 food3 > life1 life2"]);
    const settled = Object.fromEntries(dealtIds(loops[0], loops[0].whole).map((id) => [id, names]));
    expect(suggestFor(deck, all, [], settled).filter(isMutual)).toEqual([]);
  });

  it("does not call lands there and lands back two different ways", () => {
    const all = [...marked("class", "extra-lands", "landfall lands-matter"), ...marked("crucible", "landfall gy-recur", "lands-matter"), ...marked("warden", "landfall gy-recur", "landfall gy-recur"), ...marked("valakut", "gy-fill", "landfall")];
    const found = suggestFor(["class", "crucible", "warden", "valakut"].map((name) => made(name, "Enchantment")), all);
    expect(found.filter(isMutual).map(sides)).toEqual(["crucible warden > valakut"]);
  });

  it("says once what is mostly the same cards in another order", () => {
    // Each of these three helps each of the others, in its own way.
    const all = [...marked("a", "creature-tokens draw", "lifegain"), ...marked("b", "lifegain creature-tokens", "draw"), ...marked("c", "lifegain draw", "etb")];
    expect(suggestFor(["a", "b", "c"].map((name) => made(name)), all).filter(isMutual)).toHaveLength(1);
  });

  it("does not take a land that asks for life as a reason to gain some", () => {
    const all = [...marked("offshoot", "lifegain", "landfall"), ...marked("mesa", "fetch pay-life", ""), ...marked("bargain", "pay-life", "")];
    const found = suggestFor([made("offshoot"), made("mesa", "Land"), made("bargain", "Enchantment")], all);
    expect(found.map((item) => `${item.combo.name}: ${sides(item)}`).sort()).toEqual(["Gaining life: bargain > offshoot", "Lands entering: mesa > offshoot"]);
  });

  it("holds back what mostly repeats a suggestion above it, until that one is dealt with", () => {
    const all = [...marked("maker", "treasure", ""), ...marked("smith", "treasure", ""), ...marked("grid", "", "artifacts-matter artifact-etb")];
    const deck = ["maker", "smith", "grid"].map((name) => made(name, "Artifact"));
    const [first, ...rest] = suggestFor(deck, all);
    expect(rest).toEqual([]);
    expect(suggestFor(deck, all, [], { [first.id]: ["maker", "smith", "grid"] })).toHaveLength(1);
  });

  it("lets a card that changes creature types feed any kind of creature", () => {
    const all = [...marked("adaptation", "any-type", ""), ...marked("scarab", "", "zombies")];
    expect(suggestFor([made("adaptation", "Enchantment"), made("scarab", "Legendary Creature — God")], all).map(sides)).toEqual(["adaptation > scarab"]);
  });

  it("puts a huge creature beside cards that use power, and wipes beside what your board survives by", () => {
    const all = [...marked("cactuar", "huge", ""), ...marked("fling", "", "big-power"), ...marked("avacyn", "keeps-board", ""), ...marked("disk", "wipe", "")];
    const found = suggestFor([made("cactuar"), made("fling", "Instant"), made("avacyn"), made("disk", "Artifact")], all);
    expect(found.map(sides).sort()).toEqual(["avacyn > disk", "cactuar > fling"]);
  });
});
