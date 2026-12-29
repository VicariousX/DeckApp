import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Place } from "../../services/places";
import type { ScryfallCard } from "../../types/scryfallCard";

const api = vi.hoisted(() => ({ listPlaces: vi.fn(), changeCopies: vi.fn(), setTier: vi.fn() }));
const who = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));

vi.mock("../../auth/AuthProvider", () => ({ useAuth: () => who }));
vi.mock("../../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));
vi.mock("../../services/places", async (original) => ({ ...(await original<object>()), ...api }));
vi.mock("../../lib/supabaseClient", () => {
  const query: Record<string, unknown> = { maybeSingle: async () => ({ data: null, error: null }) };
  for (const name of ["select", "eq"]) query[name] = () => query;
  return { supabase: { from: () => query } };
});

import { notePlacesChanged } from "../../services/places";
import { PlacesTab } from "./PlacesTab";

const card = { id: "p1", oracle_id: "o1", name: "Alpha", type_line: "Creature" } as ScryfallCard;
const elves: Place = { kind: "deck", key: "deck:e:main", id: "e", name: "Elves", board: "main", amount: 2, changed: 0 };
const removal: Place = { kind: "drawer", key: "drawer:r", id: "r", name: "Removal", amount: 1, changed: 0 };
const liked = {
  kind: "collection", key: "collection:l", id: "l", name: "Liked", amount: 1, changed: 0, collection: { id: "l", quantity_counters: false },
} as Place;

const show = async (props: Partial<Parameters<typeof PlacesTab>[0]> = {}) => {
  render(<MemoryRouter><PlacesTab card={card} {...props} /></MemoryRouter>);
  if (who.user) await vi.waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
};
const click = async (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  who.user = { id: "u1" };
  api.listPlaces.mockReset().mockResolvedValue({ places: [elves, removal, liked], error: null });
  api.changeCopies.mockReset().mockResolvedValue({ error: null });
  api.setTier.mockReset().mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("places tab", () => {
  it("shows counts for decks, tiers for drawers and only a remove button where copies are not counted", async () => {
    await show();
    expect(field("Copies in Elves").value).toBe("2");
    expect(field("Tier in Removal").value).toBe("T1");
    expect(screen.queryByLabelText("Copies in Liked")).toBeNull();
    expect(screen.getByRole("button", { name: "Remove from Liked" })).toBeTruthy();
  });

  it("saves each step and a typed number", async () => {
    await show();
    await click("Add one to Elves");
    expect(api.changeCopies).toHaveBeenLastCalledWith(expect.objectContaining({ id: "e" }), card, 1);
    fireEvent.focus(field("Copies in Elves"));
    fireEvent.change(field("Copies in Elves"), { target: { value: "7" } });
    await act(async () => void fireEvent.blur(field("Copies in Elves")));
    expect(api.changeCopies).toHaveBeenLastCalledWith(expect.objectContaining({ id: "e" }), card, 4);
    expect(field("Copies in Elves").value).toBe("7");
    await click("Tier down in Removal");
    expect(api.setTier).toHaveBeenLastCalledWith("u1", "r", card, 2);
  });

  it("keeps a place the card left, and puts the card back as it was", async () => {
    api.listPlaces.mockResolvedValue({ places: [{ ...removal, amount: 3 }, { ...elves, amount: 1 }], error: null });
    await show();
    await click("Remove from Removal");
    expect(api.setTier).toHaveBeenLastCalledWith("u1", "r", card, null);
    await click("Put back in Removal");
    expect(api.setTier).toHaveBeenLastCalledWith("u1", "r", card, 3);
    await click("Take one out of Elves");
    expect(api.changeCopies).toHaveBeenLastCalledWith(expect.anything(), card, -1);
    await click("Put back in Elves");
    expect(api.changeCopies).toHaveBeenLastCalledWith(expect.anything(), card, 1);
    expect(field("Copies in Elves").value).toBe("1");
  });

  it("goes back to what is saved when a save fails", async () => {
    api.changeCopies.mockResolvedValue({ error: "No connection" });
    await show();
    await click("Add one to Elves");
    expect(screen.getByRole("alert").textContent).toContain("No connection");
    expect(field("Copies in Elves").value).toBe("2");
  });

  it("reads again after the card's own tools save", async () => {
    await show();
    api.listPlaces.mockResolvedValue({ places: [{ ...elves, amount: 3 }], error: null });
    await act(async () => notePlacesChanged({}));
    expect(field("Copies in Elves").value).toBe("3");
  });

  it("leaves the page's own drawer to the page", async () => {
    const onTier = vi.fn();
    await show({ drawer: { drawerId: "r", tier: 4, onTier, onRemove: vi.fn() } });
    expect(field("Tier in Removal").value).toBe("T4");
    await click("Tier down in Removal");
    expect(onTier).toHaveBeenCalledWith(5);
    expect(api.setTier).not.toHaveBeenCalled();
  });

  it("folds a long list to the places used last, and shows them all on request", async () => {
    const many = ["A", "B", "C", "D", "E", "F"].map((name, i): Place => ({
      ...removal, key: `drawer:${name}`, id: name, name, changed: i,
    }));
    api.listPlaces.mockResolvedValue({ places: many, error: null });
    await show({ drawer: { drawerId: "A", tier: 1, onTier: vi.fn(), onRemove: vi.fn() } });
    const names = () => screen.getAllByLabelText(/^Tier in/).map((item) => item.getAttribute("aria-label")!.slice(8));
    expect(names()).toEqual(["A", "F", "E"]);
    await click("Show all drawers");
    expect(names()).toEqual(["A", "B", "C", "D", "E", "F"]);
    await click("Show fewer drawers");
    expect(names()).toHaveLength(3);
  });

  it("lets the count in the open deck be typed over, by its owner only", async () => {
    const onQty = vi.fn();
    const deck = {
      card: { quantity: 1, board: "main", tag_ids: [] } as never, deckId: "x", isOwner: true, tags: [],
      onQty, onBoard: vi.fn(), onRemove: vi.fn(), onToggleTag: vi.fn(),
    };
    await show({ deck });
    fireEvent.focus(field("Copies in this deck"));
    fireEvent.change(field("Copies in this deck"), { target: { value: "4" } });
    fireEvent.blur(field("Copies in this deck"));
    expect(onQty).toHaveBeenCalledWith(3);
    cleanup();
    await show({ deck: { ...deck, isOwner: false } });
    expect(field("Copies in this deck").tagName).toBe("SPAN");
  });

  it("asks a visitor to sign in", async () => {
    who.user = null;
    await show();
    expect(screen.getByText(/Sign in to keep this card/)).toBeTruthy();
    expect(api.listPlaces).not.toHaveBeenCalled();
  });
});
