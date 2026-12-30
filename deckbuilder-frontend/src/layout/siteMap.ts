/** Each page owns one cell. Similar pages sit in a cluster so a pan stays short. */

export type Cluster = "search" | "home" | "library" | "table";

export type Zone = {
  id: string;
  label: string;
  col: number;
  row: number;
  cluster: Cluster;
  /** Asset-heavy views use the map flight as their loading screen. */
  heavy: boolean;
};

export const GRID = { cols: 6, rows: 4 };

export const ZONES = {
  simple: { id: "simple", label: "Filters", col: 1, row: 0, cluster: "search", heavy: false },
  standard: { id: "standard", label: "Name", col: 0, row: 0, cluster: "search", heavy: false },
  advanced: { id: "advanced", label: "Syntax", col: 2, row: 0, cluster: "search", heavy: false },
  results: { id: "results", label: "Results", col: 3, row: 0, cluster: "search", heavy: true },
  feed: { id: "feed", label: "Explore", col: 0, row: 3, cluster: "search", heavy: true },
  marks: { id: "marks", label: "Marks", col: 1, row: 3, cluster: "search", heavy: false },
  card: { id: "card", label: "Card", col: 4, row: 0, cluster: "search", heavy: true },
  login: { id: "login", label: "You", col: 1, row: 1, cluster: "home", heavy: false },
  home: { id: "home", label: "Home", col: 2, row: 1, cluster: "home", heavy: false },
  social: { id: "social", label: "Social", col: 3, row: 1, cluster: "home", heavy: false },
  formats: { id: "formats", label: "Formats", col: 4, row: 1, cluster: "home", heavy: false },
  public: { id: "public", label: "Public decks", col: 5, row: 1, cluster: "home", heavy: false },
  mine: { id: "mine", label: "My decks", col: 0, row: 2, cluster: "library", heavy: false },
  drawers: { id: "drawers", label: "Drawers", col: 1, row: 2, cluster: "library", heavy: true },
  collections: { id: "collections", label: "Collections", col: 2, row: 2, cluster: "library", heavy: true },
  combos: { id: "combos", label: "Combos", col: 3, row: 2, cluster: "library", heavy: true },
  deck: { id: "deck", label: "Deck", col: 4, row: 2, cluster: "table", heavy: true },
  branches: { id: "branches", label: "Branches", col: 5, row: 2, cluster: "table", heavy: false },
  play: { id: "play", label: "Play", col: 4, row: 3, cluster: "table", heavy: true },
  proxy: { id: "proxy", label: "Proxies", col: 5, row: 3, cluster: "table", heavy: false },
} as const satisfies Record<string, Zone>;

export function zoneHref(id: string, deckId?: string | null): string | null {
  switch (id) {
    case "simple":
      return "/search?mode=simple";
    case "standard":
      return "/search?mode=standard";
    case "advanced":
      return "/search?mode=advanced";
    case "results":
      return "/search/results";
    case "feed":
      return "/search?mode=explore";
    case "marks":
      return "/search?mode=marks";
    case "login":
      return "/login";
    case "home":
      return "/";
    case "social":
      return "/social";
    case "formats":
      return "/formats";
    case "public":
      return "/decks";
    case "mine":
      return "/my-decks";
    case "drawers":
      return "/drawers";
    case "collections":
      return "/collections";
    case "combos":
      return "/combos";
    case "proxy":
      return "/proxy-set";
    case "deck":
      return deckId ? `/deck/${deckId}` : "/my-decks";
    case "branches":
      return deckId ? `/deck/${deckId}/branches` : "/my-decks";
    case "play":
      return deckId ? `/play/${deckId}` : "/my-decks";
    default:
      return null;
  }
}

export function placeKey(pathname: string, search: string) {
  if (pathname === "/search") {
    const mode = new URLSearchParams(search).get("mode");
    if (mode === "advanced") return "/search?mode=advanced";
    if (mode === "explore") return "/search?mode=explore";
    if (mode === "marks") return "/search?mode=marks";
    if (mode === "simple") return "/search?mode=simple";
    return "/search?mode=standard";
  }
  return pathname;
}

export function zoneFor(key: string): Zone {
  const path = key.split("?")[0];
  if (key.includes("mode=advanced")) return ZONES.advanced;
  if (key.includes("mode=explore") || path.startsWith("/feed")) return ZONES.feed;
  if (key.includes("mode=marks")) return ZONES.marks;
  if (key.includes("mode=simple") || path.startsWith("/search/simple")) return ZONES.simple;
  if (path === "/search") return ZONES.standard;
  if (path.startsWith("/search/results")) return ZONES.results;
  if (path.startsWith("/feed")) return ZONES.feed;
  if (path.startsWith("/card/")) return ZONES.card;
  if (path.startsWith("/play/")) return ZONES.play;
  if (/^\/deck\/[^/]+\/branches/.test(path)) return ZONES.branches;
  if (path.startsWith("/deck/")) return ZONES.deck;
  if (path.startsWith("/my-decks")) return ZONES.mine;
  if (path.startsWith("/drawers")) return ZONES.drawers;
  if (path.startsWith("/collections")) return ZONES.collections;
  if (path.startsWith("/combos")) return ZONES.combos;
  if (path.startsWith("/social")) return ZONES.social;
  if (path.startsWith("/formats")) return ZONES.formats;
  if (path.startsWith("/decks")) return ZONES.public;
  if (path.startsWith("/proxy-set")) return ZONES.proxy;
  if (path.startsWith("/login")) return ZONES.login;
  return ZONES.home;
}
