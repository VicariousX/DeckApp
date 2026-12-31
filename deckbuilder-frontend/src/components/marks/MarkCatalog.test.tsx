import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FakeSupabase } from "../../test/fakeSupabase";

vi.mock("../../auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1", email: "someone@example.com" }, loading: false }) }));
vi.mock("../../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));

import { applyCatalog, mechanicById } from "../../lib/mechanics/catalog";
import { bootMechanics, loadMechanics } from "../../services/mechanicCatalog";
import { MarkCatalog } from "./MarkCatalog";

let db: FakeSupabase;

beforeEach(() => {
  db = new FakeSupabase();
  db.tables = {
    user_prefs: [{ user_id: "u1", is_admin: true }],
    mechanic_families: [{ id: "battlefield", label: "Battlefield", sort: 0 }],
    mechanics: [{ id: "etb", name: "ETB", family: "battlefield", hint: "Enters the battlefield", fed_by: [], card_type: null, retired: false }],
  };
  db.before = (request) => (request.table.endsWith("mechanic_card_counts") ? { status: 200, body: { etb: 2125 } } : undefined);
  vi.stubGlobal("fetch", db.fetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
  applyCatalog([], []);
});

const open = () => render(<MarkCatalog />, { wrapper: MemoryRouter });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("The mark catalog", () => {
  it("adds a mark, in a new category", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "New mark" }));
    type("Name", "Planeswalker ETB");
    fireEvent.change(within(document.querySelector<HTMLElement>("[data-modal-root]")!).getByLabelText("Category"), { target: { value: "+new" } });
    type("Name of the new category", "Entering");
    type("What it means", "When a planeswalker enters");
    type("Every card of this type", "Planeswalker");
    type("Cards that cause these marks", "Roles");
    fireEvent.click(screen.getByRole("button", { name: "Add mark" }));

    await screen.findByText("Planeswalker ETB added to Entering.");
    expect(db.rows("mechanic_families")).toContainEqual(expect.objectContaining({ id: "entering", label: "Entering" }));
    expect(db.rows("mechanics")).toContainEqual({
      id: "planeswalker-etb", name: "Planeswalker ETB", family: "entering", hint: "When a planeswalker enters", fed_by: ["roles"], card_type: "Planeswalker", retired: false,
    });
    expect(screen.getByRole("button", { name: "Edit Planeswalker ETB" })).toBeTruthy();
  });

  it("renames a mark under the id its cards are stored with, and shows how many have it", async () => {
    open();
    await screen.findByText("2,125 cards");
    fireEvent.click(await screen.findByRole("button", { name: "Edit ETB" }));
    type("Name", "Creature ETB");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Creature ETB saved.");
    expect(db.rows("mechanics")).toEqual([expect.objectContaining({ id: "etb", name: "Creature ETB" })]);
  });

  it("takes a mark off the list and puts it back", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Edit ETB" }));
    fireEvent.click(screen.getByRole("button", { name: "Take off the list" }));
    await screen.findByText(/^ETB is off the list/);
    expect(screen.queryByRole("button", { name: "Edit ETB" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Off the list (7)" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit ETB" }));
    fireEvent.click(screen.getByRole("button", { name: "Put back on the list" }));
    await screen.findByText("ETB is back on the list.");
    expect(db.rows("mechanics")[0]).toMatchObject({ retired: false });
  });

  it("takes a change back when the database refuses it", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Edit ETB" }));
    db.before = (request) => (request.method === "PATCH" ? { status: 403, body: { code: "42501", message: "permission denied" } } : undefined);
    type("Name", "Something else");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Not saved. Only the owner's account can change the catalog.");
    expect(mechanicById("etb")?.name).toBe("ETB");
  });

  it("won't add a mark twice", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Edit ETB" }));
    type("Name", "blink");
    expect(screen.getByText("Battlefield already has Blink.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", true);
  });

  it("lets everyone else find cards by a mark, and change nothing", async () => {
    db.tables.user_prefs = [{ user_id: "u1", is_admin: false }];
    open();
    type("Find a mark", "enters the battlefield");
    await screen.findByText("2,125 cards");
    fireEvent.click(screen.getByRole("button", { name: "Benefit" }));
    const link = new URL(screen.getByRole("link", { name: /^ETB/ }).getAttribute("href")!, "https://deckapp.test");
    expect(link.searchParams.get("q")).toBe("mech:etb:benefit");
    expect(new URLSearchParams(link.searchParams.get("from")!).get("find")).toBe("enters the battlefield");
    for (const name of [/^Edit/, /^Rename/, "New mark", /^Off the list/]) expect(screen.queryByRole("button", { name })).toBeNull();
  });
});

describe("Loading the catalog", () => {
  it("starts from the last visit's marks when the database can't be reached", async () => {
    db.rows("mechanics").push({ id: "gadgets", name: "Gadgets", family: "battlefield", hint: "" });
    expect(await loadMechanics()).toEqual({ error: null });
    applyCatalog([], []);
    db.before = () => ({ status: 500, body: { message: "down" } });
    await bootMechanics();
    await waitFor(() => expect(mechanicById("gadgets")?.name).toBe("Gadgets"));
  });

  it("works with a database that has none of the new columns", async () => {
    db.tables.mechanics = [{ id: "etb", name: "Enters", family: "battlefield", hint: "" }];
    await loadMechanics();
    expect(mechanicById("etb")).toEqual({ id: "etb", name: "Enters", family: "battlefield", hint: "" });
    expect(mechanicById("artifact-etb")?.name).toBe("Artifact ETB");
  });
});
