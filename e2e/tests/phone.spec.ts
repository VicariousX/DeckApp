import { reload, test } from "./app.ts";
import { addCard, barPlace, card, dragByTouch, expectDeck, newDeck } from "./deck.ts";

test("a card held and dragged with a finger moves to another board", async ({ page, tag }) => {
  await newDeck(page, `${tag} phone`);
  for (const name of ["Goblin Chieftain", "Sol Ring"]) await addCard(page, name);
  await dragByTouch(page, card(page, "Sol Ring"), barPlace(page, "Maybe"));
  const moved = { "main Creature": ["Goblin Chieftain"], "maybe Artifact": ["Sol Ring"] };
  await expectDeck(page, moved);
  await reload(page);
  await expectDeck(page, moved);
});
