import type { ScryfallCard } from "../types/scryfallCard";
import { normalizeMtgName } from "./cards/parseCardList";
import { fetchProxiedScryfall } from "./scryfallProxy";
import { enqueue, noteRateLimit } from "./requestQueue";
import { isScryfallPaused, tripScryfallPause } from "./scryfallPause";
import {
  autocompleteLocal,
  catalogReady,
  getCardById as catalogCardById,
  getCardByName as catalogCardByName,
  getPreferredPrintsByOracle,
  getPrintsByOracle,
  getRulingsByOracle,
  suggestLocal,
} from "./catalog/db";
import { readCatalogTier } from "./catalog/preference";

/** Temporary kill switch while Scryfall rate-limits the backend IP. */

/** Client-side card cache (by scryfall id) — cuts repeat modal/search traffic. */
const cardCache = new Map<string, ScryfallCard>();
const cardInflight = new Map<
  string,
  Promise<{ card: ScryfallCard | null; error: string | null }>
>();

const printCache = new Map<string, ScryfallCard[]>();
const printInflight = new Map<
  string,
  Promise<{ cards: ScryfallCard[]; error: string | null }>
>();

function normId(id: string): string {
  return id.trim().toLowerCase();
}

export async function fetchRandomCard(): Promise<{
  card: ScryfallCard | null;
  error: string | null;
}> {
  if (isScryfallPaused()) return { card: null, error: "Scryfall paused" };
  try {
    const res = await fetchProxiedScryfall(`/api/scryfall/random?n=${Date.now()}-${Math.random().toString(36).slice(2)}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      return {
        card: null,
        error: data?.details ?? data?.error ?? "Random card failed",
      };
    }
    const card = data as ScryfallCard;
    if (card.id) cardCache.set(normId(card.id), card);
    return { card, error: null };
  } catch {
    return { card: null, error: "Network error loading random card" };
  }
}

export async function fetchCardById(
  id: string
): Promise<{ card: ScryfallCard | null; error: string | null }> {
  const key = normId(id);
  if (!key) return { card: null, error: "Missing card id" };

  const cached = cardCache.get(key);
  if (cached) return { card: cached, error: null };

  const pending = cardInflight.get(key);
  if (pending) return pending;
  if (isScryfallPaused()) return { card: null, error: "Scryfall paused" };

  const promise = (async () => {
    try {
      if (await catalogReady()) {
        const local = await catalogCardById(key);
        if (local) {
          cardCache.set(key, local);
          return { card: local, error: null };
        }
      }
      const res = await enqueue(() =>
        fetchProxiedScryfall(`/api/scryfall/card/${encodeURIComponent(id)}`)
      );
      if (res.status === 429) { noteRateLimit(); tripScryfallPause(); }
      const data = await res.json();
      if (!res.ok) {
        return {
          card: null,
          error: data?.details ?? data?.error ?? "Card not found",
        };
      }
      const card = data as ScryfallCard;
      cardCache.set(key, card);
      if (card.id) cardCache.set(normId(card.id), card);
      return { card, error: null };
    } catch {
      return { card: null, error: "Network error loading card" };
    } finally {
      cardInflight.delete(key);
    }
  })();

  cardInflight.set(key, promise);
  return promise;
}

export type ScryfallRuling = {
  object: "ruling";
  oracle_id?: string;
  source?: string;
  published_at?: string;
  comment: string;
};

const rulingsCache = new Map<string, ScryfallRuling[]>();
const rulingsInflight = new Map<
  string,
  Promise<{ rulings: ScryfallRuling[]; error: string | null }>
>();

export async function fetchRulings(
  scryfallId: string,
  oracleId?: string
): Promise<{ rulings: ScryfallRuling[]; error: string | null }> {
  const key = normId(oracleId || scryfallId);
  if (!key) return { rulings: [], error: "Missing card id" };
  const cached = rulingsCache.get(key);
  if (cached) return { rulings: cached, error: null };
  const pending = rulingsInflight.get(key);
  if (pending) return pending;

  const promise = (async () => {
    try {
      if (await catalogReady()) {
        const local = await getRulingsByOracle(key);
        rulingsCache.set(key, local);
        return { rulings: local, error: null };
      }
      const q = oracleId ? `?oracle=${encodeURIComponent(oracleId)}` : "";
      const res = await fetchProxiedScryfall(
        `/api/scryfall/rulings/${encodeURIComponent(scryfallId)}${q}`
      );
      const data = await res.json();
      if (!res.ok) {
        return {
          rulings: [] as ScryfallRuling[],
          error: data?.details ?? data?.error ?? "Rulings failed",
        };
      }
      const list = (data?.data as ScryfallRuling[]) ?? [];
      rulingsCache.set(key, list);
      return { rulings: list, error: null };
    } catch {
      return { rulings: [], error: "Network error loading rulings" };
    } finally {
      rulingsInflight.delete(key);
    }
  })();

  rulingsInflight.set(key, promise);
  return promise;
}

export async function fetchTokenAutocomplete(
  q: string
): Promise<{ names: string[]; error: string | null }> {
  const trimmed = q.trim();
  if (trimmed.length < 2) return { names: [], error: null };
  try {
    const query = `is:token ${trimmed}`;
    const res = await fetchProxiedScryfall(
      `/api/scryfall?q=${encodeURIComponent(query)}`
    );
    const data = await res.json();
    if (!res.ok) {
      return { names: [], error: data?.error ?? "Token search failed" };
    }
    const names = ((data.data as ScryfallCard[]) ?? [])
      .map((c) => c.name)
      .filter(Boolean);
    return { names: [...new Set(names)].slice(0, 12), error: null };
  } catch {
    return { names: [], error: "Network error" };
  }
}

export async function fetchAutocomplete(
  q: string
): Promise<{ names: string[]; error: string | null }> {
  const trimmed = q.trim();
  if (trimmed.length < 2) return { names: [], error: null };
  try {
    if (await catalogReady()) {
      const names = await autocompleteLocal(trimmed);
      if (names.length) return { names, error: null };
    }
    const res = await fetchProxiedScryfall(
      `/api/scryfall/autocomplete?q=${encodeURIComponent(trimmed)}`
    );
    const data = await res.json();
    if (!res.ok) {
      return { names: [], error: data?.error ?? "Autocomplete failed" };
    }
    return { names: (data.data as string[]) ?? [], error: null };
  } catch {
    return { names: [], error: "Network error" };
  }
}

export type CardSuggestion = {
  id: string;
  oracle_id: string;
  name: string;
  mana_cost: string | null;
  type_line: string;
  cmc: number | null;
  color_identity: string[] | null;
  image: string | null;
  oracle_text: string | null;
};

function suggestionFromCard(card: ScryfallCard): CardSuggestion {
  return {
    id: card.id,
    oracle_id: (card.oracle_id || card.id).toLowerCase(),
    name: card.name,
    mana_cost: card.mana_cost ?? null,
    type_line: card.type_line ?? "",
    cmc: card.cmc ?? null,
    color_identity: card.color_identity ?? null,
    image: card.image_uris?.normal || card.image_uris?.small || card.card_faces?.[0]?.image_uris?.normal || null,
    oracle_text: card.oracle_text || card.card_faces?.map((face) => face.oracle_text).filter(Boolean).join("\n") || null,
  };
}

/** Name matches with cost and type, so a choice can be added without a second lookup. */
export async function fetchCardSuggestions(
  q: string
): Promise<{ cards: CardSuggestion[]; error: string | null }> {
  const trimmed = q.trim();
  if (trimmed.length < 2) return { cards: [], error: null };
  try {
    if (await catalogReady()) {
      const local = await suggestLocal(trimmed, 8);
      if (local.length) return { cards: local, error: null };
    }
    const { names, error } = await fetchAutocomplete(trimmed);
    if (error || !names.length) return { cards: [], error };
    const found = await fetchCardsByNames(names.slice(0, 8));
    return { cards: [...found.byName.values()].map(suggestionFromCard), error: found.error };
  } catch {
    return { cards: [], error: "Network error" };
  }
}

export async function fetchNamedCard(
  name: string,
  mode: "exact" | "fuzzy" = "exact"
): Promise<{ card: ScryfallCard | null; error: string | null }> {
  if (isScryfallPaused()) return { card: null, error: "Scryfall paused" };
  const param = mode === "exact" ? "exact" : "fuzzy";
  try {
    if (await catalogReady()) {
      const local = await catalogCardByName(name);
      if (local) {
        if (local.id) cardCache.set(normId(local.id), local);
        return { card: local, error: null };
      }
    }
    const res = await fetchProxiedScryfall(
      `/api/scryfall/named?${param}=${encodeURIComponent(name)}`
    );
    const data = await res.json();
    if (!res.ok) {
      return {
        card: null,
        error: data?.details ?? data?.error ?? "Card not found",
      };
    }
    const card = data as ScryfallCard;
    if (card?.id) cardCache.set(normId(card.id), card);
    return { card, error: null };
  } catch {
    return { card: null, error: "Network error" };
  }
}

export async function fetchPrintings(
  oracleId: string
): Promise<{ cards: ScryfallCard[]; error: string | null }> {
  const key = normId(oracleId);
  const cached = printCache.get(key);
  if (cached) return { cards: cached, error: null };

  const pending = printInflight.get(key);
  if (pending) return pending;

  const promise = (async () => {
    try {
      if (await catalogReady()) {
        const local = await getPrintsByOracle(oracleId);
        if (local.length > 1) {
          printCache.set(key, local);
          for (const c of local) {
            if (c.id) cardCache.set(normId(c.id), c);
          }
          return { cards: local, error: null };
        }
      }
      const res = await fetchProxiedScryfall(
        `/api/scryfall/prints?oracle_id=${encodeURIComponent(oracleId)}`
      );
      const data = await res.json();
      if (!res.ok) {
        return {
          cards: [],
          error: data?.details ?? data?.error ?? "Could not load printings",
        };
      }
      const cards = (data.data as ScryfallCard[]) ?? [];
      printCache.set(key, cards);
      for (const c of cards) {
        if (c.id) cardCache.set(normId(c.id), c);
      }
      return { cards, error: null };
    } catch {
      return { cards: [], error: "Network error loading printings" };
    } finally {
      printInflight.delete(key);
    }
  })();

  printInflight.set(key, promise);
  return promise;
}

export async function fetchCollectionByIds(
  ids: string[]
): Promise<{ cards: ScryfallCard[]; error: string | null }> {
  if (isScryfallPaused()) return { cards: [], error: "Scryfall paused" };
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return { cards: [], error: null };
  const out: ScryfallCard[] = [];
  const missing: string[] = [];
  for (const id of unique) {
    const cached = cardCache.get(id.toLowerCase());
    if (cached) out.push(cached);
    else if (await catalogReady()) {
      const local = await catalogCardById(id);
      if (local) {
        cardCache.set(id.toLowerCase(), local);
        out.push(local);
      } else missing.push(id);
    } else missing.push(id);
  }
  for (let i = 0; i < missing.length; i += 75) {
    if (i > 0) await new Promise((r) => setTimeout(r, 600));
    const chunk = missing.slice(i, i + 75);
    try {
      const res = await fetchProxiedScryfall("/api/scryfall/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: chunk.map((id) => ({ id })) }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { cards: out, error: data?.details ?? data?.error ?? "Collection lookup failed" };
      }
      const cards = (data.data as ScryfallCard[]) ?? [];
      for (const c of cards) {
        if (c.id) cardCache.set(c.id.toLowerCase(), c);
        out.push(c);
      }
    } catch {
      return { cards: out, error: "Network error" };
    }
  }
  return { cards: out, error: null };
}

/** Resolve marks-table oracle ids to one card each. */
export async function fetchCardsByOracleIds(
  ids: string[]
): Promise<{ cards: ScryfallCard[]; error: string | null }> {
  const unique = [...new Set(ids.map((id) => id.toLowerCase()).filter(Boolean))];
  if (!unique.length) return { cards: [], error: null };
  const out: ScryfallCard[] = [];
  const have = new Set<string>();
  if (await catalogReady()) {
    try {
      const local = await getPreferredPrintsByOracle(unique);
      for (const [key, card] of local) {
        have.add(key);
        out.push(card);
      }
    } catch {
      /* catalog miss falls through to Scryfall */
    }
  }
  const missing = unique.filter((id) => !have.has(id));
  for (let i = 0; i < missing.length; i += 75) {
    if (i > 0) await new Promise((r) => setTimeout(r, 200));
    const chunk = missing.slice(i, i + 75);
    try {
      const res = await fetchProxiedScryfall("/api/scryfall/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: chunk.map((oracle_id) => ({ oracle_id })) }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { cards: out, error: data?.details ?? data?.error ?? "Collection lookup failed" };
      }
      for (const card of (data.data as ScryfallCard[]) ?? []) {
        const key = card.oracle_id?.toLowerCase();
        if (key) have.add(key);
        out.push(card);
      }
    } catch {
      return { cards: out, error: "Network error" };
    }
  }
  return { cards: out, error: null };
}

/** Resolve up to 75 card names via Scryfall /cards/collection (batched by caller). */
export async function fetchCollectionByNames(
  names: string[]
): Promise<{
  cards: ScryfallCard[];
  notFound: string[];
  error: string | null;
}> {
  if (isScryfallPaused()) return { cards: [], notFound: names, error: "Scryfall paused" };
  if (names.length === 0) return { cards: [], notFound: [], error: null };
  try {
    const identifiers = names.map((name) => ({ name }));
    const res = await fetchProxiedScryfall("/api/scryfall/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers }),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        cards: [],
        notFound: names,
        error: data?.details ?? data?.error ?? "Collection lookup failed",
      };
    }
    const cards = (data.data as ScryfallCard[]) ?? [];
    for (const c of cards) {
      if (c.id) cardCache.set(normId(c.id), c);
    }
    const notFound = ((data.not_found as { name?: string }[]) ?? [])
      .map((n) => n.name)
      .filter((n): n is string => Boolean(n));
    return { cards, notFound, error: null };
  } catch {
    return { cards: [], notFound: names, error: "Network error" };
  }
}

/** Batch resolve names (chunks of 75) with spacing for collection rate limit. */
export async function fetchCardsByNames(
  names: string[]
): Promise<{
  byName: Map<string, ScryfallCard>;
  notFound: string[];
  error: string | null;
}> {
  const byName = new Map<string, ScryfallCard>();
  const notFound: string[] = [];
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  for (let i = 0; i < unique.length; i += 75) {
    if (i > 0) {
      // Collection endpoint is limited to 2/sec — space client batches too
      await new Promise((r) => setTimeout(r, 600));
    }
    const chunk = unique.slice(i, i + 75);
    const { cards, notFound: nf, error } = await fetchCollectionByNames(chunk);
    if (error && cards.length === 0) {
      return { byName, notFound: [...notFound, ...chunk], error };
    }
    for (const c of cards) {
      byName.set(c.name.toLowerCase(), c);
      byName.set(normalizeMtgName(c.name).toLowerCase(), c);
      const face0 = c.card_faces?.[0]?.name;
      if (face0) byName.set(face0.toLowerCase(), c);
    }
    notFound.push(...nf);
  }
  const unresolved = notFound.filter((name) => name.includes("/"));
  if (unresolved.length > 0) {
    const fronts = unresolved.map((name) => normalizeMtgName(name).split(" // ")[0]?.trim() || name);
    const second = await fetchCollectionByNames(fronts);
    for (const card of second.cards) {
      const front = (card.card_faces?.[0]?.name ?? card.name.split("//")[0] ?? "").trim().toLowerCase();
      byName.set(card.name.toLowerCase(), card);
      if (front) byName.set(front, card);
      for (const original of unresolved) {
        const originalFront = normalizeMtgName(original).split(" // ")[0]?.trim().toLowerCase();
        if (originalFront && originalFront === front) {
          byName.set(original.toLowerCase(), card);
          byName.set(normalizeMtgName(original).toLowerCase(), card);
        }
      }
    }
  }
  const resolved = notFound.filter((name) => {
    const key = name.trim().toLowerCase();
    return !byName.has(key) && !byName.has(normalizeMtgName(name).toLowerCase());
  });
  return { byName, notFound: resolved, error: null };
}
