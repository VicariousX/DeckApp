import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type AddressInfo, type Server } from "node:net";
import { createServer as createHttp } from "node:http";
import { after, before, test } from "node:test";

/** Runs the built server (npm test builds it first) in front of a made-up database. */
const OPEN = "11111111-1111-4111-8111-111111111111";
const PRIVATE = "22222222-2222-4222-8222-222222222222";

const database = createHttp((req, res) => {
  const url = new URL(req.url ?? "", "http://db");
  const id = url.searchParams.get("id")?.slice(3);
  const decks = [OPEN, PRIVATE].map((deck) => ({ id: deck, name: "Deck", format: "commander", is_public: deck === OPEN, user_id: "me" }));
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(url.pathname === "/rest/v1/decks" ? decks.filter((deck) => deck.id === id) : []));
});
const listen = async (server: Server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as AddressInfo).port;
};
let api = "";
let app: ReturnType<typeof spawn>;

before(async () => {
  const db = await listen(database);
  const spare = createServer();
  const port = await listen(spare);
  spare.close();
  await once(spare, "close");
  app = spawn(process.execPath, ["dist/index.js"], {
    env: { PATH: process.env.PATH, PORT: String(port), HOST: "127.0.0.1", BULK_ENABLED: "0", SUPABASE_URL: `http://127.0.0.1:${db}`, SUPABASE_SERVICE_ROLE_KEY: "key" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  for await (const line of app.stdout!) if (String(line).includes("listening")) break;
  api = `http://127.0.0.1:${port}`;
});
after(() => {
  app?.kill();
  database.close();
  database.closeAllConnections();
});

test("gives out public decks, and never a private one", async () => {
  const importing = (id: string) => `/api/tts/import?url=${encodeURIComponent(`https://deckapp.pages.dev/deck/${id}`)}`;
  assert.equal((await fetch(`${api}/api/tts/deck/${OPEN}`)).status, 200);
  assert.equal((await fetch(api + importing(OPEN))).status, 200);
  for (const path of [`/api/tts/deck/${PRIVATE}`, `/api/tts/deck/${PRIVATE}?link=1`, importing(PRIVATE)]) {
    const res = await fetch(api + path);
    assert.equal(res.status, 404, path);
    assert.match(((await res.json()) as { error: string }).error, /private/);
  }
});

test("has no open table or refresh addresses", async () => {
  const body = { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ state: { id: "t", seats: [] } }) };
  assert.equal((await fetch(`${api}/api/tables/t`, body)).status, 404);
  assert.equal((await fetch(`${api}/api/scryfall/bulk/refresh`, { method: "POST" })).status, 404);
  assert.equal((await fetch(`${api}/health`)).status, 200);
});
