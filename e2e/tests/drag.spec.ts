import { expect, reload, saved, test } from "./app.ts";
import { addCard, barPlace, boardOf, card, column, columnOrder, drag, expectDeck, makeTag, newDeck, view } from "./deck.ts";
import { live } from "./target.ts";

test("a card dragged to another board stays there", async ({ page, tag }) => {
  await newDeck(page, `${tag} boards`);
  for (const name of ["Goblin Chieftain", "Sol Ring"]) await addCard(page, name);
  await drag(page, card(page, "Sol Ring"), boardOf(page, "maybe"));
  const moved = { "main Creature": ["Goblin Chieftain"], "maybe Artifact": ["Sol Ring"] };
  await expectDeck(page, moved);
  await reload(page);
  await expectDeck(page, moved);
});

test("cards picked together are dragged together", async ({ page, tag }) => {
  await newDeck(page, `${tag} several`);
  for (const name of ["Goblin Chieftain", "Sol Ring", "Lightning Bolt"]) await addCard(page, name);
  await page.getByRole("button", { name: "Select cards" }).click();
  await card(page, "Goblin Chieftain").click();
  await card(page, "Lightning Bolt").click();
  await expect(page.getByText("2 selected")).toBeVisible();
  await drag(page, card(page, "Lightning Bolt"), boardOf(page, "side"));
  const moved = { "main Artifact": ["Sol Ring"], "side Creature": ["Goblin Chieftain"], "side Instant": ["Lightning Bolt"] };
  await expectDeck(page, moved);
  await reload(page);
  await expectDeck(page, moved);
});

test("dropping a card on a tag adds it, and the card keeps its other tags", async ({ page, tag, otherDevice }) => {
  await newDeck(page, `${tag} tags`);
  for (const name of ["Goblin Chieftain", "Skirk Prospector"]) await addCard(page, name);
  await makeTag(page, "Haste");
  await makeTag(page, "Mana");
  await view(page, "Tags");
  await drag(page, card(page, "Goblin Chieftain"), barPlace(page, "Haste"));
  await drag(page, card(page, "Goblin Chieftain"), barPlace(page, "Mana"));
  await drag(page, card(page, "Skirk Prospector"), column(page, "Mana"), { y: 0.95 });
  const tagged = { "main Haste": ["Goblin Chieftain"], "main Mana": ["Goblin Chieftain", "Skirk Prospector"] };
  await expectDeck(page, tagged);
  await reload(page);
  await expectDeck(page, tagged);

  const phone = await otherDevice(new URL(page.url()).pathname);
  await view(phone, "Tags");
  await expectDeck(phone, tagged);
});

test("columns keep the order they were dragged into", async ({ page, tag, otherDevice }) => {
  await newDeck(page, `${tag} columns`);
  for (const name of ["Goblin Chieftain", "Lightning Bolt", "Sol Ring"]) await addCard(page, name);
  const before = await columnOrder(page);
  const last = before.at(-1)!;
  await drag(page, page.getByRole("button", { name: `Move ${last} column` }), column(page, before[0]!));
  const after = [last, ...before.slice(0, -1)];
  await expect.poll(() => columnOrder(page)).toEqual(after);
  await reload(page);
  await expect.poll(() => columnOrder(page)).toEqual(after);
  const phone = await otherDevice(new URL(page.url()).pathname);
  await expect.poll(() => columnOrder(phone)).toEqual(after);
});

test.describe("right after signing up", () => {
  test.use({ brandNew: true });

  test("a brand-new account keeps its column order too", async ({ page, tag, otherDevice }) => {
    test.skip(Boolean(live), "The real test account is no longer new.");
    test.fail(true, "Known bug: folders and column order stay in the browser until the account has a user_prefs row (profileLibrary.ts). Remove this line once it is fixed.");
    await newDeck(page, `${tag} first deck`);
    for (const name of ["Goblin Chieftain", "Sol Ring"]) await addCard(page, name);
    const [first, last] = await columnOrder(page);
    await drag(page, page.getByRole("button", { name: `Move ${last} column` }), column(page, first!));
    await expect.poll(() => columnOrder(page)).toEqual([last, first]);
    await saved(page);
    const phone = await otherDevice(new URL(page.url()).pathname);
    await expect.poll(() => columnOrder(phone)).toEqual([last, first]);
  });
});

test("a card dropped between two others keeps its place", async ({ page, tag }) => {
  await newDeck(page, `${tag} order`);
  for (const name of ["Goblin Chieftain", "Skirk Prospector", "Goblin Warchief"]) await addCard(page, name);
  await expectDeck(page, { "main Creature": ["Goblin Chieftain", "Skirk Prospector", "Goblin Warchief"] });
  await drag(page, card(page, "Goblin Warchief"), card(page, "Goblin Chieftain"), { y: 0.15 });
  const order = { "main Creature": ["Goblin Warchief", "Goblin Chieftain", "Skirk Prospector"] };
  await expectDeck(page, order);
  await reload(page);
  await expectDeck(page, order);
});
