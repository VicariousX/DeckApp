import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const net = vi.hoisted(() => ({
  calls: [] as { path: string; names: string[] }[],
  refuse: false,
  catalog: [] as { id: string; name: string }[],
}));

vi.mock("./catalog/db", () => ({
  catalogReady: async () => net.catalog.length > 0,
  getCardsByNames: async (names: string[]) => net.catalog.filter((card) => names.includes(card.name)),
  getCardById: async () => null,
  getCardByName: async () => null,
}));

/** The pause and the card caches live as long as the page, so each test opens a new one. */
async function page() {
  vi.resetModules();
  return import("./scryfallApi");
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(net, { calls: [], refuse: false, catalog: [] });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(init.body as string) as { identifiers: { name?: string; id?: string }[] }) : null;
    const names = body?.identifiers.map((item) => item.name ?? item.id ?? "") ?? [];
    net.calls.push({ path: new URL(url, "http://x").pathname, names });
    const reply = net.refuse
      ? { error: "busy", retry_after: 30 }
      : body
        ? { data: names.map((name) => ({ id: name, name })), not_found: [] }
        : { data: ["Opt"] };
    return new Response(JSON.stringify(reply), {
      status: net.refuse ? 429 : 200,
      headers: { "content-type": "application/json" },
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("after Scryfall refuses", () => {
  it("every lookup waits, a reload included, and then works again by itself", async () => {
    net.refuse = true;
    const first = await page();
    expect((await first.fetchNamedCard("Opt")).error).toBe("Scryfall is busy. Try again in 30 seconds.");
    net.refuse = false;
    expect((await first.fetchAutocomplete("op")).error).toMatch(/busy/);

    const reloaded = await page();
    expect((await reloaded.fetchAutocomplete("op")).error).toMatch(/busy/);
    expect(net.calls).toHaveLength(1);

    vi.advanceTimersByTime(30_000);
    expect((await reloaded.fetchAutocomplete("op")).names).toEqual(["Opt"]);
  });

  it("clears the old switch that never ended", async () => {
    localStorage.setItem("deckapp.scryfall.paused", "1");
    const { fetchAutocomplete } = await page();
    expect((await fetchAutocomplete("op")).names).toEqual(["Opt"]);
  });
});

describe("cards by name", () => {
  it("asks only for names it has not seen", async () => {
    const { fetchCardsByNames } = await page();
    await fetchCardsByNames(["Opt", "Shock"]);
    await fetchCardsByNames(["Shock", "Opt"]);
    const { byName } = await fetchCardsByNames(["Opt", "Shock", "Ponder"]);
    expect([...byName.keys()].sort()).toEqual(["opt", "ponder", "shock"]);
    expect(net.calls.map((call) => call.names)).toEqual([["Opt", "Shock"], ["Ponder"]]);
  });

  it("uses the downloaded catalog first", async () => {
    net.catalog = [{ id: "1", name: "Opt" }];
    const { fetchCardsByNames } = await page();
    const { byName } = await fetchCardsByNames(["Opt", "Shock"]);
    expect(byName.size).toBe(2);
    expect(net.calls.map((call) => call.names)).toEqual([["Shock"]]);
  });

  it("returns what it found when a later batch fails", async () => {
    const { fetchCardsByNames } = await page();
    await fetchCardsByNames(["Opt"]);
    net.refuse = true;
    const { byName, error } = await fetchCardsByNames(["Opt", "Shock"]);
    expect([...byName.keys()]).toEqual(["opt"]);
    expect(error).toMatch(/busy/);
  });
});

describe("cards asked for one by one", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  it("go out as one request, and cards from a search are not asked for at all", async () => {
    const api = await page();
    api.rememberCards([{ id: id(9), name: "Known" } as never]);
    const asked = Promise.all([1, 2, 3, 9].map((n) => api.fetchCardById(id(n))));
    await vi.advanceTimersByTimeAsync(50);
    const answers = await asked;
    expect(net.calls.map((call) => call.path)).toEqual(["/api/scryfall/collection"]);
    expect(answers.map(({ card }) => card?.id)).toEqual([1, 2, 3, 9].map(id));
  });
});
