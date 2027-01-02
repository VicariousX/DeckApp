import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

type Module = typeof import("./comboCheck.js");
let copies = 0;
const load = () => import(`./comboCheck.ts?copy=${(copies += 1)}`) as Promise<Module>;

const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
const variant = (name: string, cards: number[], ...makes: string[]) => ({
  id: name,
  uses: cards.map((n) => ({ card: { oracleId: id(n) } })),
  requires: [],
  produces: makes.map((feature) => ({ feature: { name: feature } })),
  description: "Do it.\nRepeat.",
});

let sent: { main: { card: string }[]; commanders: { card: string }[] }[] = [];
let reply: () => Response;
const answer = (results: object) => new Response(JSON.stringify({ results }));

beforeEach(() => {
  sent = [];
  reply = () => answer({ included: [] });
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return reply();
  }) as typeof fetch;
});

test("passes on only combos that every card was asked about", async () => {
  const { confirmCombos } = await load();
  reply = () =>
    answer({
      included: [variant("has", [1, 2], "Infinite storm count", "Infinite mana"), variant("mislabeled", [1, 9], "Infinite mana"), variant("value", [1, 2], "Draw two cards")],
      almostIncluded: [variant("short", [1, 3], "Infinite mana")],
      includedByChangingCommanders: [variant("other", [1, 2], "Win the game")],
    });
  const { status, data } = await confirmCombos([id(1), id(2)], [id(1)]);
  assert.equal(status, 200);
  assert.deepEqual("combos" in data && data.combos.map((combo) => [combo.id, combo.makes, combo.outcome]), [["has", ["Infinite mana", "Infinite storm count"], "repeat"]]);
  assert.ok(!JSON.stringify(data).includes(id(3)) && !JSON.stringify(data).includes(id(9)));
  assert.deepEqual(sent[0]!.main, [{ card: id(2), quantity: 1 }]);
});

test("asks once for the same cards, in any order, and never for less than two or for names", async () => {
  const { confirmCombos } = await load();
  await Promise.all([confirmCombos([id(1), id(2)]), confirmCombos([id(2), id(1)])]);
  await confirmCombos([id(2), id(1)]);
  assert.equal(sent.length, 1);
  assert.equal((await confirmCombos([id(1)])).status, 200);
  assert.equal((await confirmCombos(["Sol Ring"])).status, 400);
  assert.equal(sent.length, 1);
});

test("stops asking for a while when told to slow down, and doesn't keep a failure", async () => {
  const { confirmCombos } = await load();
  reply = () => new Response("", { status: 429 });
  assert.equal((await confirmCombos([id(1), id(2)])).status, 429);
  reply = () => answer({ included: [variant("has", [1, 2], "Win the game")] });
  assert.equal((await confirmCombos([id(1), id(2)])).status, 429);
  assert.equal(sent.length, 1);
});

test("reads every page, and says so when it couldn't", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const settle = async <T,>(job: Promise<T>) => {
    let done = false;
    void job.finally(() => (done = true));
    while (!done) {
      t.mock.timers.tick(2_000);
      await new Promise((next) => setImmediate(next));
    }
    return job;
  };
  const { confirmCombos } = await load();
  const page = (included: object[], next: string | null) => new Response(JSON.stringify({ next, results: { included } }));
  reply = () => (sent.length === 1 ? page([variant("first", [1, 2], "Win the game")], "more") : page([variant("second", [1, 2], "Infinite mana")], null));
  const { data } = await settle(confirmCombos([id(1), id(2)]));
  assert.deepEqual("combos" in data && [data.combos.map((combo) => combo.id), data.complete], [["first", "second"], true]);

  sent = [];
  reply = () => (sent.length === 1 ? page([variant("first", [1, 3], "Win the game")], "more") : new Response("", { status: 500 }));
  const half = await settle(confirmCombos([id(1), id(3)]));
  assert.deepEqual("combos" in half.data && [half.data.combos.map((combo) => combo.id), half.data.complete], [["first"], false]);
  // Half an answer isn't kept.
  await settle(confirmCombos([id(1), id(3)]));
  assert.equal(sent.length, 3);
});
