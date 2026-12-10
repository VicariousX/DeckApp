import { apiUrl } from "./apiBase";

/**
 * Scryfall's JSON API is only called from the backend, which queues requests,
 * sends DeckApp's user agent, and backs off on 429. The browser never calls
 * api.scryfall.com. Card images still come from the Scryfall CDN.
 */
export async function fetchProxiedScryfall(
  apiPath: string,
  init?: RequestInit
): Promise<Response> {
  try {
    const proxy = await fetch(apiUrl(apiPath), {
      method: init?.method || "GET",
      headers: init?.headers,
      body: init?.body,
      cache: init?.cache,
    });
    const type = proxy.headers.get("content-type") || "";
    if (proxy.status < 500 && type.includes("json")) return proxy;
    return new Response(JSON.stringify({ error: "Scryfall proxy unavailable" }), {
      status: proxy.status >= 500 ? proxy.status : 502,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ error: "Scryfall proxy unreachable" }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
}
