import { apiUrl } from "./apiBase";
import { pauseScryfall, scryfallPauseLeft } from "./scryfallPause";

function failure(status: number, error: string, retryAfter?: number): Response {
  return new Response(JSON.stringify({ error, details: error, retry_after: retryAfter }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function busy(seconds: number): Response {
  return failure(429, `Scryfall is busy. Try again in ${seconds} second${seconds === 1 ? "" : "s"}.`, seconds);
}

/**
 * Scryfall's JSON API is only called from the backend, which spaces requests,
 * sends DeckApp's user agent, and stops asking after a 429. The browser never
 * calls api.scryfall.com. Card images still come from the Scryfall CDN.
 *
 * Every Scryfall request goes through here, so this is the one place that
 * respects and starts a pause.
 */
export async function fetchProxiedScryfall(
  apiPath: string,
  init?: RequestInit
): Promise<Response> {
  const left = scryfallPauseLeft();
  if (left > 0) return busy(left);
  try {
    const proxy = await fetch(apiUrl(apiPath), {
      method: init?.method || "GET",
      headers: init?.headers,
      body: init?.body,
      cache: init?.cache,
    });
    if (proxy.status === 429) {
      const body = (await proxy.json().catch(() => null)) as { retry_after?: number } | null;
      pauseScryfall(body?.retry_after);
      return busy(scryfallPauseLeft());
    }
    const type = proxy.headers.get("content-type") || "";
    if (proxy.status < 500 && type.includes("json")) return proxy;
    return failure(proxy.status >= 500 ? proxy.status : 502, "Scryfall proxy unavailable");
  } catch {
    return failure(502, "Scryfall proxy unreachable");
  }
}
