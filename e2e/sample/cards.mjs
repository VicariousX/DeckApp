import { readFileSync } from "node:fs";

/** Real cards with their real ids, as Scryfall describes them, so the same tests work on the real site. */
const CARDS = JSON.parse(readFileSync(new URL("cards.json", import.meta.url), "utf8"));
const list = (data) => ({ object: "list", total_cards: data.length, has_more: false, data });
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

function find({ id, oracle_id, name }) {
  return CARDS.find((card) => (id && same(card.id, id)) || (oracle_id && same(card.oracle_id, oracle_id)) || (name && same(card.name, name)));
}

/** Understands names, types and oracle ids, which is what the tests search for. Other search words are ignored. */
function search(query) {
  const oracles = [...query.matchAll(/oracleid:([0-9a-f-]+)/g)].map((found) => found[1]);
  if (oracles.length) return CARDS.filter((card) => oracles.includes(card.oracle_id));
  const types = [...query.matchAll(/\bt(?:ype)?:"?(\w+)/g)].map((found) => found[1].toLowerCase());
  const words = query.toLowerCase().replace(/[-\w]+[:=<>]+("[^"]*"|\S+)/g, " ").replace(/[()"!]/g, " ").split(/\s+/).filter((word) => word && word !== "or");
  return CARDS.filter(
    (card) => types.every((type) => card.type_line.toLowerCase().includes(type)) && words.every((word) => card.name.toLowerCase().includes(word))
  );
}

/** The answers of the routes in deckbuilder-backend/src/index.ts that these tests reach. */
export function answerCards(method, url, text) {
  const path = url.pathname.replace("/api/", "");
  const q = url.searchParams.get("q") ?? "";
  const ok = (body) => ({ status: 200, body });
  const missing = { status: 404, body: { error: "Not found", details: "Not found" } };

  if (path === "health") return ok({ ok: true });
  if (path === "combos/confirm") return ok({ combos: [] });
  if (path === "scryfall") return ok(list(search(q)));
  if (path === "scryfall/autocomplete") return ok({ data: CARDS.map((card) => card.name).filter((name) => name.toLowerCase().includes(q.toLowerCase())) });
  if (path === "scryfall/random") return ok(CARDS[0]);
  if (path.startsWith("scryfall/rulings/")) return ok(list([]));
  if (path === "scryfall/prints") return ok(list(CARDS.filter((card) => same(card.oracle_id, url.searchParams.get("oracle_id")))));
  if (path.startsWith("scryfall/card/")) {
    const card = find({ id: decodeURIComponent(path.slice("scryfall/card/".length)) });
    return card ? ok(card) : missing;
  }
  if (path === "scryfall/named") {
    const card = find({ name: url.searchParams.get("exact") ?? url.searchParams.get("fuzzy") });
    return card ? ok(card) : missing;
  }
  if (path === "scryfall/collection" && method === "POST") {
    const { identifiers } = JSON.parse(text);
    return ok({ ...list(identifiers.map(find).filter(Boolean)), not_found: identifiers.filter((item) => !find(item)) });
  }
  return missing;
}
