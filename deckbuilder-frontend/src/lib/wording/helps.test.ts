import { expect, it } from "vitest";
import { wordingOf, type WordedCard } from "./helps";

const card = (name: string, type: string, text: string, cmc = 3): WordedCard => ({ id: name.toLowerCase(), name, cmc, faces: [{ type, text }] });
const CARDS = [
  card("Blood Artist", "Creature — Vampire", "Whenever Blood Artist or another creature dies, target player loses 1 life and you gain 1 life."),
  card("Ashnod's Altar", "Artifact", "Sacrifice a creature: Add {C}{C}."),
  card("Krenko", "Legendary Creature — Goblin Warrior", "{T}: Create X 1/1 red Goblin creature tokens, where X is the number of Goblins you control."),
  card("Murder", "Instant", "Destroy target creature."),
  card("Solemn Simulacrum", "Artifact Creature — Golem", "When this creature enters, you may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.\nWhen this creature dies, you may draw a card."),
  card("Ephemerate", "Instant", "Exile target creature you control, then return it to the battlefield under its owner's control.\nRebound (If you cast this spell from your hand, exile it as it resolves.)"),
  card("Goblin Chieftain", "Creature — Goblin", "Haste\nOther Goblin creatures you control get +1/+1 and have haste."),
  card("Bear", "Creature — Bear", "Trample"),
  card("Elvish Mystic", "Creature — Elf Druid", "{T}: Add {G}."),
  card("Revel in Riches", "Enchantment", "Whenever a creature an opponent controls dies, create a Treasure token."),
  card("Gray Merchant", "Creature — Zombie", "When Gray Merchant enters, each opponent loses 2 life. You gain life equal to the life lost this way."),
  card("Sun Titan", "Creature — Giant", "Vigilance\nWhenever Sun Titan enters or attacks, you may return target permanent card with mana value 3 or less from your graveyard to the battlefield.", 6),
  card("Mulldrifter", "Creature — Elemental", "Flying\nWhen Mulldrifter enters, draw two cards.\nEvoke {2}{U}", 5),
];
const helps = wordingOf(CARDS);

it.each([
  ["ashnod's altar", "blood artist"],
  ["krenko", "ashnod's altar"],
  ["ephemerate", "gray merchant"],
  ["ashnod's altar", "solemn simulacrum"],
  ["goblin chieftain", "krenko"],
  ["krenko", "goblin chieftain"],
  ["murder", "revel in riches"],
])("%s helps %s", (from, to) => expect(helps(from, to)).toBe(true));

it("doesn't link what only sounds alike", () => {
  // A removal spell is not there to kill your own creature.
  expect(helps("murder", "solemn simulacrum")).toBe(false);
  // It only watches the other side.
  expect(helps("ashnod's altar", "revel in riches")).toBe(false);
  // Too large to come back this way.
  expect(helps("sun titan", "mulldrifter")).toBe(false);
  expect(helps("bear", "goblin chieftain")).toBe(false);
  expect(helps("bear", "not in the deck")).toBe(false);
  expect(helps("elvish mystic", "blood artist")).toBe(false);
});

it("reads each face as its own kind of card", () => {
  const lonely = wordingOf([
    { id: "a", name: "Giant // Snack", cmc: 3, faces: [{ type: "Creature — Giant", text: "When Giant enters, create a Food token." }, { type: "Instant — Adventure", text: "You gain 3 life." }] },
    card("Pridemate", "Creature — Cat", "Whenever you gain life, put a +1/+1 counter on this creature."),
  ]);
  expect(lonely("a", "pridemate")).toBe(true);
  expect(lonely("pridemate", "a")).toBe(false);
});
