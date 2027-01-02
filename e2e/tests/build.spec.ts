import { expect, reload, saved, test } from "./app.ts";
import { addCard, card, expectDeck, newDeck } from "./deck.ts";

const GOBLINS = {
  commander: ["Krenko, Mob Boss"],
  "main Creature": ["Goblin Chieftain", "Skirk Prospector"],
  "main Artifact": ["Sol Ring"],
  "main Land": ["12 Mountain"],
  "maybe Sorcery": ["Blasphemous Act"],
};

test("a deck built by name is the same after a reload and on another device", async ({ page, tag, otherDevice }) => {
  await newDeck(page, `${tag} goblins`);
  await addCard(page, "Krenko, Mob Boss", "commander");
  for (const name of ["Goblin Chieftain", "Skirk Prospector", "Sol Ring", "Mountain"]) await addCard(page, name);
  await addCard(page, "Blasphemous Act", "maybe");

  await page.getByRole("button", { name: "Options for Mountain" }).click();
  await page.getByRole("textbox", { name: "Quantity" }).fill("12");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expectDeck(page, GOBLINS);

  await reload(page);
  await expectDeck(page, GOBLINS);

  const phone = await otherDevice("/my-decks");
  await phone.getByRole("link", { name: new RegExp(`${tag} goblins`) }).first().click();
  await expectDeck(phone, GOBLINS);
});

test("fast quantity changes end on the last one", async ({ page, tag }) => {
  await newDeck(page, `${tag} mountains`);
  await addCard(page, "Mountain");
  await page.getByRole("button", { name: "Options for Mountain" }).click();
  const more = page.getByRole("button", { name: "Increase quantity" });
  for (let n = 0; n < 9; n += 1) await more.click();
  await page.getByRole("button", { name: "Decrease quantity" }).click();
  await page.keyboard.press("Escape");
  await expectDeck(page, { "main Land": ["9 Mountain"] });
  await reload(page);
  await expectDeck(page, { "main Land": ["9 Mountain"] });
});

test("undo and redo are saved like any other edit", async ({ page, tag }) => {
  await newDeck(page, `${tag} undo`);
  await addCard(page, "Sol Ring");
  await addCard(page, "Lightning Bolt");
  const both = { "main Artifact": ["Sol Ring"], "main Instant": ["Lightning Bolt"] };

  await card(page, "Sol Ring").getByRole("button", { name: /^Options/ }).click();
  await page.getByRole("menu").getByRole("button", { name: "Remove" }).click();
  await expectDeck(page, { "main Instant": ["Lightning Bolt"] });
  await saved(page);

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expectDeck(page, both);
  await saved(page);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await reload(page);
  await expectDeck(page, both);
});

test("edits made without a connection are saved when it returns", async ({ page, tag }) => {
  await newDeck(page, `${tag} offline`);
  await addCard(page, "Sol Ring");
  await addCard(page, "Lightning Bolt");
  await saved(page);

  await page.context().setOffline(true);
  await card(page, "Sol Ring").getByRole("button", { name: /^Options/ }).click();
  await page.getByRole("menu").getByRole("button", { name: "Remove" }).click();
  await expectDeck(page, { "main Instant": ["Lightning Bolt"] });
  await expect(page.getByText("Your latest changes are not saved yet")).toBeVisible();

  await page.context().setOffline(false);
  await expect(page.getByText("Your latest changes are not saved yet")).toBeHidden();
  await reload(page);
  await expectDeck(page, { "main Instant": ["Lightning Bolt"] });
});

test("only a public deck opens for someone else, and they can't change it", async ({ page, tag, visitor }) => {
  await newDeck(page, `${tag} sharing`);
  await addCard(page, "Sol Ring");
  await saved(page);
  const path = new URL(page.url()).pathname;
  await expect((await visitor(path)).getByText("This deck isn’t available")).toBeVisible();

  await page.getByRole("button", { name: "Deck", exact: true }).click();
  await page.getByText("Public", { exact: true }).click();
  await saved(page);
  const guest = await visitor(path);
  await expect(guest.getByRole("button", { name: "Sol Ring", exact: true })).toBeVisible();
  await expect(guest.getByLabel("Card name")).toHaveCount(0);
  await expect(guest.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
});

test("cards added from the search panel land on the board picked there", async ({ page, tag }) => {
  await newDeck(page, `${tag} search`);
  await page.getByRole("group", { name: "Deck tools" }).getByRole("button", { name: "Search" }).click();
  const panel = page.getByRole("complementary", { name: "Card search" });
  await panel.getByRole("button", { name: "Name", exact: true }).click();
  await panel.getByRole("combobox").fill("Goblin Chieftain");
  await page.keyboard.press("Enter");
  await panel.getByRole("radio", { name: "Side" }).click();
  await panel.getByRole("button", { name: /Add.*Goblin Chieftain/ }).first().click();
  await expectDeck(page, { "side Creature": ["Goblin Chieftain"] });
  await reload(page);
  await expectDeck(page, { "side Creature": ["Goblin Chieftain"] });
});
