import { expect, type Locator, type Page } from "@playwright/test";

/** How a person works the deck page. Places and cards are found by the marks listed in src/lib/deck/dropSpot.ts. */

export type Board = "main" | "side" | "maybe" | "commander";
const SHORT: Record<Board, string> = { main: "Main", side: "Side", maybe: "Maybe", commander: "Cmd" };

export async function newDeck(page: Page, name: string) {
  await page.goto("/my-decks");
  await page.getByRole("button", { name: "New deck" }).click();
  await page.getByPlaceholder("Deck name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/deck\//);
  await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
}

export async function addCard(page: Page, name: string, board: Board = "main") {
  // Without room for the fields, such as on a phone, they are behind a button.
  if (!(await page.getByLabel("Add to").isVisible())) await page.getByRole("button", { name: "Add", exact: true, expanded: false }).click();
  await page.getByLabel("Add to").selectOption({ label: SHORT[board] });
  await page.getByLabel(board === "commander" ? "Commander name" : "Card name").fill(name);
  await page.keyboard.press("Enter");
  await expect(card(page, name).first()).toBeVisible();
}

export const card = (page: Page | Locator, name: string) =>
  page.locator("[data-drag-card]").filter({ has: page.locator(`button[aria-label="Options for ${name}"]`) });

/** A board on the page itself, not its name on the bar that shows while dragging. */
export const boardOf = (page: Page, board: Board) => page.locator(`#root [data-drop="board:${board}"]`);

/** A place on the bar that shows while cards are dragged. Tags no card has yet are only there. */
export const barPlace = (page: Page, name: string) => page.locator("[data-drop-bar] [data-drop]").getByText(name, { exact: true });

export const column = (page: Page, name: string, board: Board = "main") => page.locator(`[data-cols="${board}"][data-col-name="${name}"]`);

/** The deck as it is on screen: what stands in each column, in order, by board. */
export async function deckOn(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(() => {
    const out: Record<string, string[]> = {};
    for (const el of document.querySelectorAll<HTMLElement>("[data-drag-card]")) {
      const zone = el.closest<HTMLElement>("[data-drop]")!;
      const board = zone.dataset.drop!.split(":")[1];
      const name = el.querySelector("button[aria-label^='Options for ']")!.getAttribute("aria-label")!.slice("Options for ".length);
      const many = /×(\d+)/.exec(el.textContent ?? "")?.[1];
      (out[zone.dataset.colName ? `${board} ${zone.dataset.colName}` : board] ??= []).push(many ? `${many} ${name}` : name);
    }
    return out;
  });
}

export const expectDeck = (page: Page, deck: Record<string, string[]>) => expect.poll(() => deckOn(page)).toEqual(deck);

/** The order of a board's columns, as the page counts it. */
export const columnOrder = (page: Page, board: Board = "main") =>
  page.locator(`[data-cols="${board}"]`).evaluateAll((columns) =>
    columns.sort((a, b) => Number((a as HTMLElement).dataset.colAt) - Number((b as HTMLElement).dataset.colAt)).map((el) => (el as HTMLElement).dataset.colName)
  );

export async function view(page: Page, ...choices: string[]) {
  const button = page.getByRole("button", { name: "View", exact: true });
  await button.click();
  for (const name of choices) await page.getByRole("dialog", { name: "View" }).getByRole("button", { name, exact: true }).click();
  await button.click();
}

export async function makeTag(page: Page, name: string) {
  await page.getByRole("tab", { name: "Tags" }).click();
  await page.getByPlaceholder("New tag name").fill(name);
  await page.getByRole("button", { name: "Create tag" }).click();
  await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Cards" }).click();
}

type Spot = { x: number; y: number };

async function middle(target: Locator, at?: { x?: number; y?: number }): Promise<Spot> {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width * (at?.x ?? 0.5), y: box.y + box.height * (at?.y ?? 0.5) };
}

/** Two drawn frames, which is how often the app looks at where a held card is. */
const frames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

/** Press, move and let go with the mouse. `at` is where on the target, as a share of its size. */
export async function drag(page: Page, from: Locator, to: Locator, at?: { x?: number; y?: number }) {
  // Scrolls to it and waits until it stands still, because the columns are laid out again after an edit.
  await from.hover({ trial: true });
  const start = await middle(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 12, start.y + 4, { steps: 3 });
  await frames(page);
  // Measured after it is picked up, because the page can make room for more places then.
  const end = await middle(to, at);
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await frames(page);
  await page.mouse.up();
  await frames(page);
}

/** The same with a finger: hold until the card is picked up, then move. */
export async function dragByTouch(page: Page, from: Locator, to: Locator) {
  // Scrolls to it and waits until it stands still, because the columns are laid out again after an edit.
  await from.hover({ trial: true });
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", spot?: Spot) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: spot ? [spot] : [] });
  const start = await middle(from);
  await send("touchStart", start);
  await expect(from).toHaveAttribute("data-held", "");
  // Browsers leave out the first few pixels of a touch, so one short move may not arrive.
  for (const by of [12, 24, 36]) await send("touchMove", { x: start.x, y: start.y - by });
  await expect(to).toBeVisible();
  const end = await middle(to);
  for (let step = 1; step <= 6; step += 1) await send("touchMove", { x: start.x + ((end.x - start.x) * step) / 6, y: start.y + ((end.y - start.y) * step) / 6 });
  await frames(page);
  await send("touchEnd");
  await frames(page);
}
