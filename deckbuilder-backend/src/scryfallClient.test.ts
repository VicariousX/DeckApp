import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

type Client = typeof import("./scryfallClient.js");
type Sent = { url: string; at: number };

let sent: Sent[] = [];
let reply: (url: string) => Response;
let copies = 0;

/** The module keeps its lines, pause and cache in memory, so each test loads a new copy. */
async function client(): Promise<Client> {
  copies += 1;
  return import(`./scryfallClient.ts?copy=${copies}`) as Promise<Client>;
}

const ok = (body: unknown = { ok: true }) => new Response(JSON.stringify(body), { status: 200 });
const refused = (retryAfter?: string) =>
  new Response("{}", { status: 429, headers: retryAfter ? { "retry-after": retryAfter } : {} });

/** Moves the fake clock in small steps so that promises between timers get to run. */
async function pass(ms: number) {
  for (let done = 0; done < ms; done += 10) {
    mock.timers.tick(10);
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  }
}

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_000_000 });
  mock.method(console, "warn", () => {});
  sent = [];
  reply = () => ok();
  globalThis.fetch = (async (url: string) => {
    sent.push({ url, at: Date.now() });
    return reply(url);
  }) as typeof fetch;
});

test("searches keep half a second apart, and autocomplete does not wait for them", async () => {
  const { scryfallGet } = await client();
  for (const q of ["a", "b", "c"]) void scryfallGet(`/cards/search?q=${q}`);
  void scryfallGet("/cards/autocomplete?q=so");
  await pass(1_500);
  const searches = sent.filter((item) => item.url.includes("search")).map((item) => item.at);
  assert.equal(searches.length, 3);
  assert.ok(searches[1]! - searches[0]! >= 500 && searches[2]! - searches[1]! >= 500);
  assert.ok(sent.find((item) => item.url.includes("autocomplete"))!.at - 1_000_000 < 100);
});

test("a refusal stops every request, answers at once, and ends by itself", async () => {
  const { scryfallGet } = await client();
  reply = () => refused("40");
  const first = scryfallGet("/cards/search?q=a");
  await pass(50);
  assert.equal((await first).status, 429);

  reply = () => ok();
  const during = scryfallGet("/cards/autocomplete?q=so");
  await pass(10);
  assert.deepEqual((await during).data, {
    error: "Scryfall is busy. Try again in 40 seconds.",
    details: "Scryfall is busy. Try again in 40 seconds.",
    retry_after: 40,
  });
  assert.equal(sent.length, 1);

  await pass(40_000);
  const after = scryfallGet("/cards/autocomplete?q=so");
  await pass(200);
  assert.equal((await after).status, 200);
});

test("a table import waits out the pause", async () => {
  const { scryfallPost } = await client();
  reply = () => (sent.length === 1 ? refused() : ok({ data: [] }));
  const answer = scryfallPost("/cards/collection", { identifiers: [] }, { waitOutPause: true });
  await pass(29_000);
  assert.equal(sent.length, 1);
  await pass(3_000);
  assert.equal((await answer).status, 200);
});

test("the same question asked twice is sent once, except for random cards", async () => {
  const { scryfallGet } = await client();
  void scryfallGet("/cards/named?exact=Opt");
  void scryfallGet("/cards/named?exact=Opt");
  void scryfallGet("/cards/random");
  void scryfallGet("/cards/random");
  await pass(2_500);
  void scryfallGet("/cards/named?exact=Opt");
  await pass(700);
  assert.equal(sent.filter((item) => item.url.includes("named")).length, 1);
  assert.equal(sent.filter((item) => item.url.includes("random")).length, 2);
});

test("the cache drops the oldest answers once it is full", async () => {
  const { scryfallGet } = await client();
  const big = "x".repeat(9_000_000);
  reply = () => ok(big);
  for (let i = 0; i < 5; i += 1) void scryfallGet(`/cards/${i}`);
  await pass(1_000);
  void scryfallGet("/cards/4");
  void scryfallGet("/cards/0");
  await pass(500);
  assert.deepEqual(sent.slice(5).map((item) => item.url), ["https://api.scryfall.com/cards/0"]);
});
