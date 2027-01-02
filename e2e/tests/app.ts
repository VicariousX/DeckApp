import { test as base, expect, type Browser, type BrowserContextOptions, type Page, type Request } from "@playwright/test";
import { SERVER_PORT } from "../sample/ports.mjs";
import { live } from "./target.ts";

type Account = { email: string; password: string };

/** What the page used to reach the account, so a test can tidy up after itself with the same rights. */
type Access = { rest: string; headers: Record<string, string> };

const CARD_PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#3d5266"/></svg>`;

/** Watches what a page sends to the account. */
class Saves {
  private open = new Map<Request, string>();
  private last = Date.now();
  access: Access | null = null;

  constructor(page: Page) {
    let leaving = false;
    // Loading another page drops what the last one was still sending, and the browser doesn't always say so.
    page.on("framenavigated", (frame) => {
      if (!leaving || frame !== page.mainFrame()) return;
      leaving = false;
      this.open.clear();
    });
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) leaving = true;
      if (!request.url().includes("/rest/v1/")) return;
      const { apikey, authorization } = request.headers();
      if (authorization) this.access = { rest: request.url().split("/rest/v1/")[0] + "/rest/v1", headers: { apikey, authorization } };
      if (request.method() === "GET") return;
      this.open.set(request, `${request.method()} ${new URL(request.url()).pathname}`);
      this.last = Date.now();
    });
    const done = (request: Request) => {
      if (this.open.delete(request)) this.last = Date.now();
    };
    page.on("requestfinished", done);
    page.on("requestfailed", done);
  }

  /** The app gathers edits for up to 0.6 seconds before it sends them, so a second of silence means all is sent. */
  async settled() {
    const waiting = () => (this.open.size ? [...this.open.values()] : Date.now() - this.last < 1000 ? ["a quiet second"] : []);
    await expect.poll(waiting, { message: "everything is saved", intervals: [100] }).toEqual([]);
  }
}

const watched = new WeakMap<Page, Saves>();

/** Wait until the page has nothing left to send. */
export const saved = (page: Page) => watched.get(page)!.settled();

/** Wait for the saves, then load the page again from the account. */
export async function reload(page: Page) {
  await saved(page);
  await page.reload();
}

async function prepare(page: Page) {
  watched.set(page, new Saves(page));
  if (live) return;
  await page.route("https://cards.scryfall.io/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: CARD_PICTURE }));
}

export async function signIn(page: Page, { email, password }: Account) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

type Tools = {
  /** Sample data only: an account that has never saved a preference, as right after signing up. */
  brandNew: boolean;
  account: Account;
  /** Unlike any other test's, for the names of things that are made. */
  tag: string;
  /** The same person in a browser that has never opened DeckApp, so everything comes from the account. */
  otherDevice: (path: string) => Promise<Page>;
  /** Someone who is not signed in. */
  visitor: (path: string) => Promise<Page>;
};

/** `page` is signed in. Decks and combos with the test's tag in their name are deleted at the end. */
export const test = base.extend<Tools & { signedOut: Page }>({
  // eslint-disable-next-line no-empty-pattern
  tag: async ({}, use) => {
    await use(`e2e ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`);
  },

  brandNew: [false, { option: true }],

  account: async ({ tag, brandNew }, use) => {
    if (live) return use(live);
    const account = { email: `${tag.replace(" ", "-")}@sample.test`, password: "sample-password" };
    const made = await fetch(`http://127.0.0.1:${SERVER_PORT}/auth/v1/signup`, { method: "POST", body: JSON.stringify(account) });
    expect(made.ok).toBe(true);
    if (!brandNew) await used((await made.json()) as { access_token: string; user: { id: string } });
    await use(account);
  },

  page: async ({ page, account, tag }, use) => {
    await prepare(page);
    await signIn(page, account);
    await use(page);
    await saved(page).catch(() => {});
    const access = watched.get(page)!.access;
    if (access) await tidy(access, tag);
  },

  signedOut: async ({ browser, contextOptions }, use) => {
    const { page, close } = await fresh(browser, contextOptions);
    await use(page);
    await close();
  },

  otherDevice: async ({ browser, contextOptions, account }, use) => {
    const opened: (() => Promise<void>)[] = [];
    await use(async (path) => {
      const { page, close } = await fresh(browser, contextOptions);
      opened.push(close);
      await signIn(page, account);
      await page.goto(path);
      return page;
    });
    for (const close of opened) await close();
  },

  visitor: async ({ browser, contextOptions }, use) => {
    const opened: (() => Promise<void>)[] = [];
    await use(async (path) => {
      const { page, close } = await fresh(browser, contextOptions);
      opened.push(close);
      await page.goto(path);
      return page;
    });
    for (const close of opened) await close();
  },
});

async function fresh(browser: Browser, options: BrowserContextOptions) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await prepare(page);
  return { page, close: () => context.close() };
}

/** Gives a sample account its preferences row, which a person gets with the first thing they save there, such as a combo. */
async function used({ access_token, user }: { access_token: string; user: { id: string } }) {
  const made = await fetch(`http://127.0.0.1:${SERVER_PORT}/rest/v1/user_prefs`, {
    method: "POST",
    headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ user_id: user.id }),
  });
  expect(made.ok).toBe(true);
}

/** Only ever touches what has this test's tag in its name. */
async function tidy({ rest, headers }: Access, tag: string) {
  const json = { ...headers, "content-type": "application/json" };
  await fetch(`${rest}/decks?name=like.${encodeURIComponent(`*${tag}*`)}`, { method: "DELETE", headers });
  const [prefs] = (await (await fetch(`${rest}/user_prefs?select=user_id,combos`, { headers })).json()) as { user_id: string; combos: { name: string }[] | null }[];
  const combos = prefs?.combos ?? [];
  const kept = combos.filter((combo) => !combo.name.includes(tag));
  if (kept.length < combos.length) {
    await fetch(`${rest}/user_prefs?user_id=eq.${prefs.user_id}`, { method: "PATCH", headers: json, body: JSON.stringify({ combos: kept }) });
  }
}

export { expect };
