import { describe, expect, it } from "vitest";
import { checkCard, readCard, type LiveMark } from "./check";
import { fromScryfall, type CheckCard } from "./text";
import type { ScryfallCard } from "../../../types/scryfallCard";

const card = (name: string, type: string, text: string, more: Partial<CheckCard> = {}): CheckCard => ({ id: name, name, type, cost: "{2}", text, keywords: [], layout: "normal", ...more });
const says = (of: CheckCard) => readCard(of).flatMap((reading) => (reading.role ? [`${reading.mark} ${reading.role}`] : []));
const bot = (mark: string, relation: LiveMark["relation"]): LiveMark => ({ mark, relation });

const fling = card("Fling", "Instant", "As an additional cost to cast this spell, sacrifice a creature.\nFling deals damage equal to the sacrificed creature's power to any target.");
const artist = card("Blood Artist", "Creature — Vampire", "Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life.");
const pyromancer = card("Young Pyromancer", "Creature — Human Shaman", "Whenever you cast an instant or sorcery spell, create a 1/1 red Elemental creature token.");

describe("Reading a card's wording", () => {
  it("tells causes from payoffs", () => {
    expect(says(artist)).toEqual(expect.arrayContaining(["dies benefit", "drain cause"]));
    expect(says(pyromancer)).toEqual(expect.arrayContaining(["spellslinger benefit", "creature-tokens cause"]));
    expect(says(card("Glorious Anthem", "Enchantment", "Creatures you control get +1/+1."))).toContain("lord cause");
  });

  it("keeps Ramp for extra mana without a condition", () => {
    const mana = (of: CheckCard) => says(of).filter((mark) => /ramp|fixing/.test(mark));
    expect(mana(card("Sol Ring", "Artifact", "{T}: Add {C}{C}."))).toEqual(["ramp cause"]);
    expect(mana(card("Stoic Farmer", "Creature — Dwarf Peasant", "When this creature enters, search your library for a basic Plains card and reveal it. If an opponent controls more lands than you, put it onto the battlefield tapped. Otherwise, put it into your hand. Then shuffle."))).toContain("conditional-ramp cause");
    expect(mana(fling)).toEqual([]);
  });

  it("shows the printed line it went by, and skips reminder text", () => {
    const drifter = card("Mulldrifter", "Creature — Elemental", "Flying\nWhen this creature enters, draw two cards.\nEvoke {2}{U} (You may cast this spell for its evoke cost. If you do, it's sacrificed when it enters.)", { keywords: ["Flying", "Evoke"] });
    expect(readCard(drifter).find((reading) => reading.mark === "enters-ability")?.line).toBe("When this creature enters, draw two cards.");
    expect(says(drifter).filter((mark) => mark.startsWith("aristocrats"))).toEqual([]);
  });

  it("asks for Cost reduction only when other cards get cheaper", () => {
    expect(says(card("Goblin Electromancer", "Creature — Goblin Wizard", "Instant and sorcery spells you cast cost {1} less to cast."))).toContain("cost-reduce cause");
    expect(says(card("Price of Fame", "Instant", "This spell costs {2} less to cast if it targets a legendary creature.\nDestroy target creature.\nSurveil 2."))).not.toContain("cost-reduce cause");
    expect(says(card("Bite Down on Crime", "Sorcery", "As an additional cost to cast this spell, you may collect evidence 6. This spell costs {2} less to cast if evidence was collected."))).not.toContain("cost-reduce cause");
  });

  it("tells apart setting up the top card, using it and digging", () => {
    const top = (of: CheckCard) => says(of).filter((mark) => /^(topdeck|top-set|dig) /.test(mark));
    expect(top(card("Vampiric Tutor", "Instant", "Search your library for a card, then shuffle and put that card on top. You lose 2 life."))).toEqual(["top-set cause"]);
    expect(top(card("Future Sight", "Enchantment", "Play with the top card of your library revealed.\nYou may play lands and cast spells from the top of your library."))).toEqual(["topdeck cause"]);
    expect(top(card("Muxus", "Creature — Goblin", "When this creature enters, reveal the top six cards of your library. Put all Goblin creature cards from among them onto the battlefield and the rest on the bottom of your library in a random order."))).toEqual(["dig cause"]);
    expect(top(card("Opt", "Instant", "Scry 1.\nDraw a card."))).toEqual([]);
  });

  it("asks for Tap ability only where untapping gives more than mana", () => {
    const taps = (text: string) => says(card("Some Card", "Creature — Human", text)).includes("tap-ability benefit");
    expect(taps("{T}: This creature deals 1 damage to any target.")).toBe(true);
    expect(taps("{T}: Add {G}.")).toBe(false);
    expect(taps("{1}, {T}, Sacrifice this creature: Draw a card.")).toBe(false);
  });

  it("keeps a high life total and losing life apart", () => {
    const life = (text: string) => says(card("Some Card", "Creature — Human", text)).filter((mark) => /^(low-life|lifelink-matter) /.test(mark));
    expect(life("Whenever you lose life during your turn, draw a card.")).toEqual(["low-life benefit"]);
    expect(life("As long as you have 30 or more life, this creature gets +5/+5.")).toEqual(["lifelink-matter benefit"]);
  });

  it("tells what kind of token a card makes, and what it waits for", () => {
    expect(says(card("Tireless Tracker", "Creature — Human Scout", "Whenever a land you control enters, investigate."))).toContain("artifact-tokens cause");
    expect(says(card("Monstrous Rage", "Instant", "Target creature gets +2/+0 until end of turn. Create a Monster Role token attached to it."))).toContain("enchantment-tokens cause");
    expect(says(card("Aatchik", "Creature — Insect Druid", "When Aatchik enters, create a 1/1 green Insect creature token for each artifact card in your graveyard."))).not.toContain("artifact-tokens cause");

    const fireweaver = says(card("Reckless Fireweaver", "Creature — Human Artificer", "Whenever an artifact you control enters, this creature deals 1 damage to each opponent."));
    expect(fireweaver).toContain("artifact-etb benefit");
    expect(fireweaver).not.toContain("etb benefit");

    expect(says(card("Dreams", "Enchantment", "Whenever an opponent draws a card, this enchantment deals 1 damage to that player."))).toEqual(expect.arrayContaining(["opponent-draws benefit"]));
    expect(says(card("Mentor", "Enchantment", "Whenever you attack, draw a card."))).toContain("attackers benefit");
    expect(says(card("Prayer", "Enchantment", "Whenever a creature attacks you, you gain 1 life."))).not.toContain("attackers benefit");
  });

  it("tells a card's own death from watching others die", () => {
    const own = says(card("Solemn", "Artifact Creature — Golem", "When this creature dies, you may draw a card."));
    expect(own).toContain("own-death benefit");
    expect(own).not.toContain("dies benefit");
    expect(says(artist)).not.toContain("own-death benefit");
  });

  it("joins the faces of a card", () => {
    const read = fromScryfall({ id: "1", oracle_id: "AB", name: "A // B", layout: "transform", card_faces: [{ name: "A", type_line: "Creature", oracle_text: "Flying" }, { name: "B", type_line: "Land", oracle_text: "{T}: Add {G}." }] } as unknown as ScryfallCard);
    expect(read).toMatchObject({ id: "ab", type: "Creature // Land", text: "Flying\n//\n{T}: Add {G}." });
  });
});

describe("Comparing it with a card's marks", () => {
  it("is only clear about cards nobody has checked", () => {
    const fresh = checkCard(artist, []).suggestions;
    expect(fresh.find((tip) => tip.mark === "aristocrats")).toMatchObject({ action: "add", relation: "benefit", clear: true });
    const again = checkCard(artist, [bot("drain", "cause")]).suggestions;
    expect(again.map((tip) => tip.mark)).toContain("dies");
    expect(again.some((tip) => tip.clear || tip.mark === "drain")).toBe(false);
  });

  it("never suggests changing a mark a person made, but says where the wording differs", () => {
    const marks: LiveMark[] = [{ mark: "spellslinger", relation: "cause", person: true }, { mark: "mill", relation: "cause", person: true }];
    const { suggestions, people } = checkCard(pyromancer, marks);
    expect(suggestions.map((tip) => tip.mark)).not.toEqual(expect.arrayContaining(["spellslinger"]));
    expect(people).toEqual([
      expect.objectContaining({ mark: "spellslinger", says: expect.stringContaining("looks like benefit") }),
      expect.objectContaining({ mark: "mill", says: "No wording found for this mark" }),
    ]);
  });

  it("keeps to what was decided before", () => {
    expect(checkCard(artist, [], [{ card: artist.id, mark: "dies", has: false }]).suggestions.map((tip) => tip.mark)).not.toContain("dies");
    const ramp = [bot("ramp", "cause")];
    expect(checkCard(fling, ramp).suggestions).toContainEqual(expect.objectContaining({ mark: "ramp", action: "remove", clear: false }));
    expect(checkCard(fling, ramp, [{ card: fling.id, mark: "ramp", has: true }]).suggestions.map((tip) => tip.mark)).not.toContain("ramp");
  });

  it("says when it can't tell", () => {
    expect(checkCard(card("Odd", "Enchantment", "Players play with their shoes off."), []).puzzling).toBe(true);
    expect(checkCard(card("Bear", "Creature — Bear", ""), []).puzzling).toBe(false);
  });

  it("reads the marks of the second round", () => {
    const marks = (type: string, text: string) => checkCard(card("Test", type, text), []).suggestions.map((tip) => `${tip.mark} ${tip.relation}`);
    expect(marks("Artifact", "{T}: Add {C}{C}{C}.\n{3}: Untap this artifact.")).toContain("self-untap benefit");
    expect(marks("Creature — Cat", "When this creature enters, return a creature you control to its owner's hand.")).toContain("recall cause");
    expect(marks("Creature — Kraken", "When this creature enters, return target creature an opponent controls to its owner's hand.")).not.toContain("recall cause");
    expect(marks("Instant", "Permanents you control gain hexproof and indestructible until end of turn.")).toContain("keeps-board cause");
    expect(marks("Enchantment", "Equip abilities you activate cost {1} less to activate.")).not.toContain("ability-cheaper cause");
  });
});
