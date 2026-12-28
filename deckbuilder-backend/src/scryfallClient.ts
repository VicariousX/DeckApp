/**
 * Scryfall upstream client: request spacing, one shared pause after a 429, and
 * a short-lived cache with a size limit.
 *
 * Official limits (https://scryfall.com/docs/api/rate-limits):
 * - /cards/search, /cards/named, /cards/random, /cards/collection → 2/sec
 * - everything else → 10/sec
 * - a 429 limits access for 30 seconds, and asking again during that time can
 *   lead to a longer ban
 *
 * Each class has its own line, so autocomplete does not wait behind searches.
 */

const SCRYFALL_HEADERS: Record<string, string> = {
  "User-Agent": "DeckApp/1.0 (https://github.com/VicariousX/DeckApp; deck builder)",
  Accept: "application/json",
};

type Answer = { status: number; data: unknown };

type CacheEntry = Answer & {
  size: number;
  expires: number;
};

type Lane = { gap: number; last: number; chain: Promise<unknown> };

// Together these stay under 10 requests a second.
const slowLane: Lane = { gap: 550, last: 0, chain: Promise.resolve() };
const fastLane: Lane = { gap: 130, last: 0, chain: Promise.resolve() };

const DEFAULT_PAUSE_S = 30;
const LONGEST_PAUSE_S = 120;
/** No request goes out before this time. */
let pausedUntil = 0;

/** About 40 MB of JSON text. The server has 512 MB for everything. */
const CACHE_LIMIT = 40_000_000;
let cacheSize = 0;
/** Oldest use first. */
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<Answer>>();

function laneFor(path: string): Lane {
  return /^\/cards\/(search|named|random|collection)/.test(path) ? slowLane : fastLane;
}

const MINUTE = 60_000;

function cacheTtlMs(path: string): number {
  if (path.startsWith("/cards/random")) return 0;
  if (path.startsWith("/cards/autocomplete")) return 10 * MINUTE;
  if (path.startsWith("/cards/collection")) return 5 * MINUTE;
  // Cards, searches, printings and rulings change at most once a day.
  if (path.startsWith("/cards/")) return 60 * MINUTE;
  return 2 * MINUTE;
}

function forget(key: string) {
  const entry = cache.get(key);
  if (!entry) return;
  cache.delete(key);
  cacheSize -= entry.size;
}

function getCached(key: string): Answer | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    forget(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, hit);
  return { status: hit.status, data: hit.data };
}

function setCache(key: string, path: string, answer: Answer, size: number): void {
  const ttl = cacheTtlMs(path);
  // Don't cache rate-limit or server errors
  if (answer.status === 429 || answer.status >= 500 || ttl <= 0 || size > CACHE_LIMIT / 4) return;
  forget(key);
  cache.set(key, { ...answer, size, expires: Date.now() + ttl });
  cacheSize += size;
  for (const oldest of cache.keys()) {
    if (cacheSize <= CACHE_LIMIT) break;
    forget(oldest);
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache) if (now > entry.expires) forget(key);
}, 60_000).unref();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pausedAnswer(): Answer | null {
  const left = Math.ceil((pausedUntil - Date.now()) / 1000);
  if (left <= 0) return null;
  const error = `Scryfall is busy. Try again in ${left} seconds.`;
  return { status: 429, data: { error, details: error, retry_after: left } };
}

/** Runs one request at a time per lane. During a pause it answers at once instead of holding the line. */
function send(method: "GET" | "POST", path: string, key: string, body?: string): Promise<Answer> {
  const lane = laneFor(path);
  const job = lane.chain.then(async (): Promise<Answer> => {
    const early = pausedAnswer();
    if (early) return early;
    const wait = lane.last + lane.gap - Date.now();
    if (wait > 0) await sleep(wait);
    // The other lane may have been refused while this one waited.
    const late = pausedAnswer();
    if (late) return late;
    lane.last = Date.now();

    const res = await fetch(`https://api.scryfall.com${path}`, {
      method,
      headers: { ...SCRYFALL_HEADERS, ...(body ? { "Content-Type": "application/json" } : {}) },
      body,
      // A request that never answers would hold up the whole line.
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 429) {
      const asked = Number(res.headers.get("retry-after"));
      const seconds = Math.min(LONGEST_PAUSE_S, Math.max(DEFAULT_PAUSE_S, Number.isFinite(asked) ? asked : 0));
      pausedUntil = Math.max(pausedUntil, Date.now() + seconds * 1000);
      console.warn(`[scryfall] 429 on ${path.split("?")[0]}; no requests for ${seconds}s`);
      return pausedAnswer()!;
    }
    const text = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return { status: res.ok ? 502 : res.status, data: { error: "Invalid JSON from Scryfall" } };
    }
    const answer = { status: res.status, data };
    setCache(key, path, answer, text.length);
    return answer;
  });
  lane.chain = job.catch(() => undefined);
  return job;
}

/** Shares one request between callers asking the same thing at once. */
function request(method: "GET" | "POST", path: string, body?: string): Promise<Answer> {
  const key = `${method}:${path}:${body ?? ""}`;
  const cached = getCached(key);
  if (cached) return Promise.resolve(cached);
  // Two people asking for a random card should not get the same one.
  const shared = !path.startsWith("/cards/random");
  const existing = shared ? inflight.get(key) : undefined;
  if (existing) return existing;
  const promise = send(method, path, key, body).finally(() => inflight.delete(key));
  if (shared) inflight.set(key, promise);
  return promise;
}

/**
 * For work that nobody can retry by hand, such as a Tabletop Simulator import:
 * waits out a pause and asks once more.
 */
async function patiently(ask: () => Promise<Answer>): Promise<Answer> {
  const first = await ask();
  if (first.status !== 429) return first;
  await sleep(Math.max(0, pausedUntil - Date.now()) + 250);
  return ask();
}

type Options = { waitOutPause?: boolean };

export function scryfallGet(pathAndQuery: string, options: Options = {}): Promise<Answer> {
  const ask = () => request("GET", pathAndQuery);
  return options.waitOutPause ? patiently(ask) : ask();
}

export function scryfallPost(path: string, body: unknown, options: Options = {}): Promise<Answer> {
  const text = JSON.stringify(body);
  const ask = () => request("POST", path, text);
  return options.waitOutPause ? patiently(ask) : ask();
}
