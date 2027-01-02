import type { Page } from "@playwright/test";
import { expect, reload, saved, test } from "./app.ts";
import { addCard, drag, newDeck } from "./deck.ts";

/** The link maker, with the cards it holds so far. */
const maker = (page: Page) => page.getByRole("complementary", { name: /^(New|Edit) link$/ });

async function openCombos(page: Page) {
  await page.getByRole("tab", { name: "Combos" }).click();
}

async function putInLink(page: Page, ...names: string[]) {
  for (const name of names) {
    await maker(page).getByPlaceholder("Card name").fill(name);
    await maker(page).getByRole("button", { name: new RegExp(`^${name}`) }).first().click();
    await expect(maker(page).getByRole("button", { name: `Remove ${name}` })).toBeVisible();
  }
}

/** A saved link as the List view shows it. */
const listed = (page: Page, result: string) => page.getByRole("article").filter({ hasText: result });

async function makeCombo(page: Page, result: string) {
  await openCombos(page);
  await page.getByRole("button", { name: "New link" }).click();
  await putInLink(page, "Kiki-Jiki, Mirror Breaker", "Zealous Conscripts");
  await maker(page).getByLabel("What happens?").fill(result);
  await maker(page).getByRole("button", { name: "Save link" }).click();
  await expect(maker(page)).toBeHidden();
}

test("a combo made on the deck page is saved and shows on the Combos page of another device", async ({ page, tag, otherDevice }) => {
  const result = `Infinite goblins ${tag}`;
  await newDeck(page, `${tag} twin`);
  for (const name of ["Kiki-Jiki, Mirror Breaker", "Zealous Conscripts"]) await addCard(page, name);
  await makeCombo(page, result);

  await reload(page);
  await openCombos(page);
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(listed(page, result)).toContainText("Ready");
  await expect(listed(page, result)).toContainText("Zealous Conscripts");

  const phone = await otherDevice("/combos");
  await expect(phone.getByRole("button", { name: new RegExp(`^${result}`) })).toBeVisible();
});

test("changing a combo is saved, and a deleted one stays gone", async ({ page, tag }) => {
  const result = `Infinite hasty copies ${tag}`;
  const renamed = `Infinite combat ${tag}`;
  await newDeck(page, `${tag} edits`);
  await addCard(page, "Zealous Conscripts");
  await makeCombo(page, result);
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(listed(page, result)).toContainText("1 of 2");

  await listed(page, result).getByRole("button", { name: /^Edit/ }).click();
  await putInLink(page, "Impact Tremors");
  await maker(page).getByLabel("What happens?").fill(renamed);
  await maker(page).getByRole("button", { name: "Save link" }).click();
  await reload(page);
  await openCombos(page);
  await expect(listed(page, renamed)).toContainText("Impact Tremors");
  await expect(listed(page, result)).toHaveCount(0);

  await page.getByRole("button", { name: "Web", exact: true }).click();
  await page.getByRole("button", { name: "Edit map" }).click();
  await bubble(page, renamed).getByRole("button", { name: "Delete" }).click();
  await expect(bubble(page, renamed)).toHaveCount(0);
  await reload(page);
  await openCombos(page);
  // Says that the combos have been read, and that none of them are in this deck.
  await expect(page.getByText(/^(No combos yet|None of your combos)/)).toBeVisible();
});

const bubble = (page: Page, result: string) => page.locator("[data-bubble]").filter({ has: page.getByLabel(`What happens, now ${result}`) });

test("a combo drawn by dragging cards on the map is saved", async ({ page, tag }) => {
  const result = `Infinite damage ${tag}`;
  await newDeck(page, `${tag} map`);
  for (const name of ["Kiki-Jiki, Mirror Breaker", "Zealous Conscripts", "Impact Tremors"]) await addCard(page, name);
  // One link first, because the map only shows once there is something on it.
  await makeCombo(page, result);
  await page.getByRole("button", { name: "Edit map" }).click();
  const tray = page.getByRole("complementary", { name: "Cards to link" });
  await drag(page, tray.getByRole("button", { name: "Impact Tremors" }), bubble(page, result), { x: 0.8, y: 0.88 });
  await expect(bubble(page, result).getByRole("button", { name: "Impact Tremors" })).toBeVisible();
  await saved(page);

  await reload(page);
  await openCombos(page);
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(listed(page, result)).toContainText("Impact Tremors");
});
