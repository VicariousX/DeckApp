import { fetchCardsByOracleIds, rememberCards } from "../scryfallApi";
import { fetchProxiedScryfall } from "../scryfallProxy";
import { MATCH_ALL, type MechTerm, type SearchBranch } from "../mechanics/search";
import { oracleIdsForMechanic } from "../../services/mechanicMarkService";
import type { ScryfallCard } from "../../types/scryfallCard";
import { compileQuery } from "./localQuery";

/** Scryfall searches are spaced about half a second apart, so one search stops here. */
export const MAX_REQUESTS = 40;
const PAGE_CARDS = 175;
const MAX_QUERY = 950;
const ID_TERM = 49;

type Page = { data: ScryfallCard[]; total: number; more: boolean };
type Budget = { left: number; partial: boolean };
export type Collected = { cards: ScryfallCard[]; partial: boolean };

const idOf = (card: ScryfallCard) => card.oracle_id?.toLowerCase() ?? "";

async function searchPage(q: string, page: number): Promise<Page> {
  const response = await fetchProxiedScryfall(
    `/api/scryfall?${new URLSearchParams({ q, page: String(page) }).toString()}`
  );
  if (response.status === 404) return { data: [], total: 0, more: false };
  if (response.status === 429) {
    const body = (await response.json()) as { error?: string };
    throw new Error(body.error);
  }
  if (!response.ok) throw new Error("Could not apply the other search filters.");
  const json = (await response.json()) as { data?: ScryfallCard[]; total_cards?: number; has_more?: boolean };
  rememberCards(json.data ?? []);
  return { data: json.data ?? [], total: json.total_cards ?? 0, more: Boolean(json.has_more) };
}

/** Every oracle id carrying any of these marks. */
export async function markedIds(terms: MechTerm[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const term of terms) {
    const { ids, error } = await oracleIdsForMechanic(term.id, term.relation);
    if (error) throw new Error(error);
    for (const id of ids) out.add(id.toLowerCase());
  }
  return out;
}

async function hydrateEdhrec(cards: ScryfallCard[], cancelled: () => boolean): Promise<ScryfallCard[]> {
  const missing = cards.filter((card) => typeof card.edhrec_rank !== "number" && card.oracle_id);
  if (!missing.length) return cards;
  const ranks = new Map<string, number>();
  for (let index = 0; index < missing.length; index += 75) {
    if (cancelled()) return cards;
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 150));
    const chunk = missing.slice(index, index + 75);
    const response = await fetchProxiedScryfall("/api/scryfall/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: chunk.map((card) => ({ oracle_id: card.oracle_id })) }),
    });
    if (!response.ok) continue;
    const json = (await response.json()) as { data?: ScryfallCard[] };
    for (const card of json.data ?? []) {
      if (typeof card.edhrec_rank === "number") ranks.set(idOf(card), card.edhrec_rank);
    }
  }
  return cards.map((card) => {
    const rank = ranks.get(idOf(card));
    return rank == null ? card : { ...card, edhrec_rank: rank };
  });
}

async function readPages(
  q: string,
  from: number,
  accept: (card: ScryfallCard) => void,
  budget: Budget,
  cancelled: () => boolean
) {
  for (let page = from; ; page += 1) {
    if (cancelled()) return;
    if (budget.left <= 0) {
      budget.partial = true;
      return;
    }
    budget.left -= 1;
    const { data, more } = await searchPage(q, page);
    data.forEach(accept);
    if (!more) return;
  }
}

/** Cards among `ids` that match `q`, asking about the ids or reading the results, whichever is shorter. */
async function liveWithin(q: string, ids: Set<string>, budget: Budget, cancelled: () => boolean) {
  const found = new Map<string, ScryfallCard>();
  if (!ids.size) return found;
  const accept = (card: ScryfallCard) => {
    const id = idOf(card);
    if (ids.has(id) && !found.has(id)) found.set(id, card);
  };
  const perRequest = Math.floor((MAX_QUERY - q.length - 3) / ID_TERM);
  const requestsFor = (count: number) => (perRequest > 0 ? Math.ceil(count / perRequest) : Infinity);

  if (requestsFor(ids.size) > 2) {
    if (budget.left <= 0) {
      budget.partial = true;
      return found;
    }
    budget.left -= 1;
    const first = await searchPage(q, 1);
    first.data.forEach(accept);
    if (!first.more) return found;
    const pagesLeft = Math.ceil(first.total / PAGE_CARDS) - 1;
    if (pagesLeft <= requestsFor(ids.size - found.size)) {
      await readPages(q, 2, accept, budget, cancelled);
      return found;
    }
  }

  const waiting = [...ids].filter((id) => !found.has(id));
  for (let i = 0; i < waiting.length; i += perRequest) {
    if (cancelled()) return found;
    if (budget.left <= 0) {
      budget.partial = true;
      return found;
    }
    budget.left -= 1;
    const terms = waiting.slice(i, i + perRequest).map((id) => `oracleid:${id}`);
    const { data } = await searchPage(`${q} (${terms.join(" or ")})`, 1);
    data.forEach(accept);
  }
  return found;
}

/** Gathers the cards of every alternative. `partial` means the request limit cut it short. */
export async function collectBranches(
  branches: SearchBranch[],
  rankByEdhrec: boolean,
  cancelled: () => boolean
): Promise<Collected> {
  const out = new Map<string, ScryfallCard>();
  const budget: Budget = { left: MAX_REQUESTS, partial: false };
  const add = (card: ScryfallCard) => {
    const key = idOf(card) || card.id;
    if (!out.has(key)) out.set(key, card);
  };

  for (const branch of branches) {
    if (cancelled()) break;
    const query = branch.parts.join(" ");
    const banned = await markedIds(branch.exclude);

    if (!branch.include.length) {
      await readPages(query || MATCH_ALL, 1, (card) => {
        if (!banned.has(idOf(card))) add(card);
      }, budget, cancelled);
      continue;
    }

    let allowed = [...(await markedIds(branch.include.slice(0, 1)))].filter((id) => !banned.has(id));
    for (const term of branch.include.slice(1)) {
      const marked = await markedIds([term]);
      allowed = allowed.filter((id) => marked.has(id));
    }
    if (cancelled() || !allowed.length) continue;

    const fetched = await fetchCardsByOracleIds(allowed);
    if (fetched.error) throw new Error(fetched.error);
    const cards =
      rankByEdhrec || /\bedhrec/i.test(query) ? await hydrateEdhrec(fetched.cards, cancelled) : fetched.cards;

    // Conditions DeckApp can check itself narrow the list before Scryfall is asked about the rest.
    const known = branch.parts.filter((part) => compileQuery(part));
    const match = compileQuery(known.join(" ")) ?? (() => true);
    const narrowed = cards.filter(match);
    if (known.length === branch.parts.length) narrowed.forEach(add);
    else (await liveWithin(query, new Set(narrowed.map(idOf)), budget, cancelled)).forEach(add);
  }
  return { cards: [...out.values()], partial: budget.partial };
}
