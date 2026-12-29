// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getCardPrefs } from "../lib/cardPrefs";
import type { DeckCard } from "../types/deck";
import { DeckSettings } from "./CardSettings";
import { CommandZone } from "./CommandZone";

vi.mock("../auth/ArtPreferencesProvider", () => ({ useArtPreferences: () => ({ artByOracleId: new Map(), saveArtNotes: vi.fn() }) }));

const card = (name: string) =>
  ({ id: name, oracle_id: name, scryfall_id: `${name}-print`, name, type_line: "Legendary Creature", mana_cost: null, quantity: 1, board: "commander" }) as DeckCard;

const props = { empty: <p>Pick one</p>, imageFor: () => undefined, illegal: () => false, onOpen: vi.fn(), onMenu: vi.fn(), editing: false, onDone: vi.fn(), zoneRef: () => {} };

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it("starts with the commander first in the list and keeps another choice", () => {
  expect(getCardPrefs().commandZone).toBe("group");
  render(<DeckSettings />);
  expect(screen.getByRole("button", { name: "First in the list" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Wide banner" }));
  expect(getCardPrefs().commandZone).toBe("banner");
  expect(screen.getByRole("button", { name: "Wide banner" }).getAttribute("aria-pressed")).toBe("true");
});

it("falls back to the list for a look it does not know", () => {
  localStorage.setItem("deckapp.cardPrefs", JSON.stringify({ commandZone: "sideways" }));
  expect(getCardPrefs().commandZone).toBe("group");
});

it.each(["header", "banner"] as const)("shows both partners in the %s", (look) => {
  render(<CommandZone look={look} cards={[card("Tymna"), card("Thrasios")]} {...props} />);
  expect(screen.getByRole("region", { name: "Commanders" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Thrasios" }));
  expect(props.onOpen).toHaveBeenCalledWith(expect.objectContaining({ name: "Thrasios" }));
  expect(screen.getByRole("button", { name: "Options for Tymna" })).toBeTruthy();
});

it("offers help while there is no commander", () => {
  render(<CommandZone look="banner" cards={[]} {...props} />);
  expect(screen.getByText("Pick one")).toBeTruthy();
});
