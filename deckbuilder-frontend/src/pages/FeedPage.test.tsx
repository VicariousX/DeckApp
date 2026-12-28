import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const feed = vi.hoisted(() => ({ greenAt: 0, batches: 0 }));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../auth/ArtPreferencesProvider", () => ({
  useArtPreferences: () => ({ resolveImageUrl: async () => null, artRevision: 0, artByOracleId: new Map(), preferredPrintings: new Map() }),
}));
vi.mock("../lib/feed/engine", async (original) => ({
  ...(await original<typeof import("../lib/feed/engine")>()),
  pullFeed: async () => {
    feed.batches += 1;
    const color = feed.batches === feed.greenAt ? "g" : "r";
    return { thin: false, picks: [{ oracleId: `${color}-${feed.batches}`, reason: "new", mechanicId: "tokens", mechanic: "Tokens", note: "" }] };
  },
}));
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchCardsByOracleIds: async (ids: string[]) => ({
    cards: ids.map((id) => ({ id, oracle_id: id, name: `Card ${id}`, color_identity: [id[0].toUpperCase()] })),
    error: null,
  }),
}));

import { FeedPage } from "./FeedPage";

const ENDED = /No cards that fit these filters/;

beforeEach(() => {
  feed.batches = 0;
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
  localStorage.setItem("deckapp.exploreView", "catalog");
  localStorage.setItem("deckapp.cardFeed", JSON.stringify({ colors: ["G"] }));
});

describe("Explore with a color filter", () => {
  it("keeps looking when a whole batch is the wrong color", async () => {
    feed.greenAt = 4;
    render(<FeedPage embedded />, { wrapper: MemoryRouter });
    await waitFor(() => expect(document.body.innerHTML).toContain("Card g-4"));
  });

  it("stops, and says why, when nothing fits", async () => {
    feed.greenAt = -1;
    render(<FeedPage embedded />, { wrapper: MemoryRouter });
    expect(await screen.findByText(ENDED)).toBeTruthy();
    expect(feed.batches).toBe(12);
  });
});
