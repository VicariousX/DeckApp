import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { loadCombos, newColumn, saveCombos, type ComboCard } from "../lib/combos";

const lookup = vi.hoisted(() => ({ textCalls: 0, marks: [] as object[] }));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchAutocomplete: async () => ({ names: [], error: null }),
  fetchCardsByNames: async (names: string[]) => {
    lookup.textCalls += 1;
    return {
      byName: new Map(names.map((name) => [name.toLowerCase(), { id: name, name, oracle_text: "Draw two cards." }])),
      notFound: [],
      error: null,
    };
  },
}));
vi.mock("../services/mechanicMarkService", async (original) => ({
  ...(await original<typeof import("../services/mechanicMarkService")>()),
  listScopes: async () => new Map(),
  scopeKey: (card: string, mark: string) => `${card} ${mark}`,
  listMarksForOracles: async () => ({ marks: lookup.marks, error: null }),
}));

const card = (name: string): ComboCard => ({ id: name, oracle_id: name, scryfall_id: name, name, type_line: "Instant" });

/** Every store is remembered for the life of the page, so each test starts from a new one. */
async function openPage() {
  vi.resetModules();
  const { CombosPage } = await import("./CombosPage");
  render(<CombosPage />, { wrapper: MemoryRouter });
}

beforeEach(() => {
  lookup.textCalls = 0;
  lookup.marks = [];
  localStorage.setItem("deckapp.web.view", "web");
  saveCombos(null, [
    {
      id: "c1",
      name: "Wheel",
      updated_at: "",
      columns: [
        { ...newColumn("Draw"), id: "a", cards: [card("Opt"), card("Shock")] },
        { ...newColumn("More"), id: "b", cards: [card("Ponder")] },
      ],
    },
  ]);
});

const openView = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("Combos page", () => {
  it("gives the web the whole window, and gives it back on Escape or when the page closes", async () => {
    await openPage();
    const full = () => document.documentElement.hasAttribute("data-full-screen");
    const toggle = await screen.findByRole("button", { name: "Full screen" });
    fireEvent.click(toggle);
    expect(full()).toBe(true);

    // A picked link closes first.
    fireEvent.keyDown(screen.getByRole("button", { name: "Wheel, combo" }), { key: "Enter" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(full()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(full()).toBe(false);

    fireEvent.click(toggle);
    cleanup();
    expect(full()).toBe(false);
  });

  it("opens on the web, where a picked link shows its cards and keeps a note", async () => {
    await openPage();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Wheel, combo" }), { key: "Enter" });
    const note = await screen.findByLabelText("What Draw does here");
    fireEvent.change(note, { target: { value: "Digs for the rest" } });
    fireEvent.blur(note);
    expect(loadCombos(null)[0].columns[0].note).toBe("Digs for the rest");
    fireEvent.click(screen.getByRole("button", { name: /^Opt/, expanded: false }));
    expect(await screen.findByText("Draw two cards.")).toBeTruthy();
  });

  it("marks a pair that doesn't work together in the link's details", async () => {
    await openPage();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Wheel, combo" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("button", { name: /^Ponder/, expanded: false }));
    fireEvent.click(await screen.findByRole("button", { name: "Opt", pressed: true }));
    expect(loadCombos(null)[0].links).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Opt, doesn’t work with the open card" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Works with 1 of 2" })).toBeTruthy();
    expect(screen.getByText("Not with Ponder")).toBeTruthy();
  });

  it("opens the lock on cards that work together, and says which don't", async () => {
    await openPage();
    openView("Combination lock");
    expect(screen.getByText("Way 1 of 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Works with Ponder" }));
    fireEvent.click(screen.getByRole("button", { name: "Ponder", pressed: true }));
    expect(screen.getByText("Opt doesn’t work with Ponder")).toBeTruthy();
    expect(screen.getByText("1 way works")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show one that works" }));
    expect(screen.getByRole("button", { name: "Open Shock" })).toBeTruthy();
    expect(loadCombos(null)[0].columns[0].face).toBe(1);
    fireEvent.keyDown(screen.getByRole("group", { name: /^Draw: Shock/ }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("button", { name: "They do work" }));
    expect(screen.getByText("Way 1 of 2")).toBeTruthy();
  });

  it("finds shared mechanics from rules text on the map", async () => {
    await openPage();
    openView("Synergy map");
    expect(await screen.findByRole("heading", { name: "Draw" })).toBeTruthy();
    expect(lookup.textCalls).toBe(1);
  });
});

describe("bubbles", () => {
  it("are what the page opens on, with a card in each of its bubbles and all of them marked when one is picked", async () => {
    localStorage.removeItem("deckapp.web.view");
    const two = (id: string, name: string, other: string) => ({ id, name, kind: "combo" as const, updated_at: "", columns: [{ ...newColumn("Rock"), id: `${id}a`, cards: [card("Basalt")] }, { ...newColumn("End"), id: `${id}b`, cards: [card(other)] }] });
    saveCombos(null, [two("m", "Infinite mana", "Rings"), two("n", "Infinite mana", "Power"), two("o", "Infinite damage", "Torch"), two("p", "Infinite life", "Feeder")]);
    await openPage();
    await screen.findByRole("button", { name: "Infinite mana, 2 combos" });
    const copies = () => screen.getAllByRole("button", { name: "Basalt" });
    expect(copies()).toHaveLength(3);
    fireEvent.click(copies()[1]);
    expect(copies().every((copy) => copy.dataset.marked)).toBe(true);
    fireEvent.keyDown(copies()[1], { key: "Escape" });
    expect(copies().some((copy) => copy.dataset.marked)).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Infinite mana, 2 combos" }));
    fireEvent.click(screen.getByRole("button", { name: "Basalt + Power" }));
    expect(screen.getByRole("button", { name: "Rings" }).dataset.faint).toBe("");
    expect(screen.getByRole("button", { name: "Power" }).dataset.faint).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Tangled" }));
    expect(localStorage.getItem("deckapp.web.view")).toBe("web");
  });
});

describe("changing links on the map", () => {
  const press = (name: string, at = 0) => fireEvent.click(screen.getAllByRole("button", { name })[at]);
  const saved = () => loadCombos(null).map((combo) => [combo.name, combo.columns.map((part) => part.cards.map((item) => item.name))]);

  it("adds, takes out and undoes by tapping, and saves a new link once it is whole", async () => {
    await openPage();
    press("Edit map");
    const tray = screen.getByRole("complementary", { name: "Cards to link" });
    const take = (name: string) => fireEvent.click([...tray.querySelectorAll("button")].find((item) => item.textContent === name)!);

    take("Opt");
    press("Start a new link");
    expect(saved()).toHaveLength(1);
    take("Shock");
    press("Needed as well");
    expect(screen.getByText("Say what happens to save")).toBeTruthy();
    const name = screen.getByLabelText("What happens");
    fireEvent.change(name, { target: { value: "Draws cards" } });
    fireEvent.blur(name);
    expect(saved()).toEqual([["Draws cards", [["Opt"], ["Shock"]]], ["Wheel", [["Opt", "Shock"], ["Ponder"]]]]);

    // The last bubble is the saved one.
    const wheel = document.querySelector<HTMLElement>('[data-bubble="c1"]')!;
    fireEvent.click(wheel.querySelector('[data-card="opt"]')!);
    press("Take out of Wheel");
    expect(saved()[1]).toEqual(["Wheel", [["Shock"], ["Ponder"]]]);
    press("Undo");
    expect(saved()[1]).toEqual(["Wheel", [["Opt", "Shock"], ["Ponder"]]]);

    // With one card left it can't be a link, so the saved one stays.
    fireEvent.click(wheel.querySelector('[data-card="ponder"]')!);
    press("Take out of Wheel");
    expect(saved()[1]).toEqual(["Wheel", [["Opt", "Shock"], ["Ponder"]]]);
    expect(screen.getByText(/Until then the saved one stays as it was/)).toBeTruthy();
    press("Back to saved");
    expect(document.querySelectorAll('[data-bubble="c1"] [data-card]')).toHaveLength(3);
  });

  it("changes combos with the same result in one bubble, and shows them apart", async () => {
    const two = (id: string, a: string, b: string) => ({ id, name: "Infinite mana", kind: "combo" as const, updated_at: "", columns: [a, b].map((name, i) => ({ ...newColumn(), id: `${id}${i}`, cards: [card(name)] })) });
    saveCombos(null, [two("m", "Basalt", "Rings"), two("n", "Basalt", "Power")]);
    await openPage();
    press("Edit map");
    const bubble = () => document.querySelector<HTMLElement>('[data-bubble="r:infinite mana"]')!;
    const tray = (name: string) => fireEvent.click([...screen.getByRole("complementary", { name: "Cards to link" }).querySelectorAll("button")].find((item) => item.textContent === name)!);
    const on = (name: string) => fireEvent.click(bubble().querySelector(`[data-card="${name}"]`)!);
    const parts = () => saved().map(([, cards]) => JSON.stringify(cards));

    // Another way to the same thing, one card at a time.
    tray("Rings");
    press("Another way to Infinite mana");
    expect(saved()).toHaveLength(2);
    tray("Power");
    press("Needed with Rings");
    expect(parts()).toEqual(['[["Rings"],["Power"]]', '[["Basalt"],["Rings"]]', '[["Basalt"],["Power"]]']);
    press("Undo");
    press("Undo");

    // On a card of both combos it goes into both, in one step.
    tray("Rings");
    on("power");
    press("Or, instead of Power");
    expect(parts()).toEqual(['[["Basalt"],["Rings"]]', '[["Basalt"],["Power","Rings"]]']);
    press("Undo");
    on("basalt");
    press("Take out of 2 combos for Infinite mana");
    expect(parts()).toEqual(['[["Basalt"],["Rings"]]', '[["Basalt"],["Power"]]']);
    press("Back to saved");

    press("Show apart");
    expect(bubble()).toBeNull();
    expect(document.querySelectorAll("[data-bubble]")).toHaveLength(2);
    press("Merge results");
    expect(bubble()).toBeTruthy();
    localStorage.removeItem("deckapp.web.apart");
  });

  it("lets a pair stand in for one card", async () => {
    const two = (id: string, name: string, a: string, b: string) => ({ id, name, kind: "combo" as const, updated_at: "", columns: [a, b].map((one, i) => ({ ...newColumn(), id: `${id}${i}`, cards: [card(one)] })) });
    saveCombos(null, [two("k", "Infinite tokens", "Krenko", "Staff"), two("o", "Other", "Mantle", "Paruns")]);
    await openPage();
    press("Edit map");
    const tray = (name: string) => fireEvent.click([...screen.getByRole("complementary", { name: "Cards to link" }).querySelectorAll("button")].find((item) => item.textContent === name)!);
    const on = (name: string) => fireEvent.click(document.querySelector(`[data-bubble="k"] [data-card="${name}"]`)!);
    tray("Mantle");
    on("staff");
    press("Or, instead of Staff");
    tray("Paruns");
    on("mantle");
    press("Together with Mantle, instead of Staff");
    expect(saved()[0]).toEqual(["Infinite tokens", [["Krenko"], ["Staff", "Mantle", "Paruns"]]]);
    expect(loadCombos(null)[0].columns[1].together).toEqual([["Mantle", "Paruns"]]);
  });

  it("starts from an empty map", async () => {
    saveCombos(null, []);
    await openPage();
    press("Edit map");
    expect(screen.getByText("Drag a card here to start a link, or tap one.")).toBeTruthy();
  });
});

describe("payoffs", () => {
  const link = (id: string, name: string, kind: "combo" | "synergy", cards: string[]) => ({ id, name, kind, updated_at: "", columns: cards.map((item, i) => ({ ...newColumn(), id: `${id}${i}`, cards: [card(item)] })) });
  const inBubble = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-bubble="${id}"] [data-card]`)].map((item) => item.dataset.card);

  it("stand beside the combo that helps them, and go when they are turned off", async () => {
    localStorage.removeItem("deckapp.web.view");
    lookup.marks = ["cobra", "swarm"].map((oracle_id) => ({ id: oracle_id, oracle_id, mechanic_id: "landfall", relation: "benefit", status: "accepted" }));
    saveCombos(null, [link("l", "Infinite landfall", "combo", ["Kodama", "Turf"]), link("m", "Infinite mana", "combo", ["Basalt", "Rings"]), link("s", "Good", "synergy", ["Cobra", "Swarm"])]);
    await openPage();
    await screen.findByRole("heading", { name: "Helped by lands entering" });
    expect(inBubble("p:lands")).toEqual(["cobra", "swarm"]);
    expect(screen.getByRole("button", { name: "Lands entering" }).dataset.to).toBe("p:lands");

    const payoff = document.querySelector<HTMLElement>('[data-bubble="p:lands"]')!;
    fireEvent.click(screen.getByRole("button", { name: "Infinite mana, combo" }));
    expect(payoff.dataset.faint).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Infinite landfall, combo" }));
    expect(payoff.dataset.faint).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Payoffs" }));
    expect(screen.queryByRole("heading", { name: "Helped by lands entering" })).toBeNull();
    expect(screen.getByRole("button", { name: "Infinite landfall, combo" })).toBeTruthy();
  });
});

describe("combos with the same result", () => {
  const two = (id: string, other: string) => ({ id, name: "Infinite mana", updated_at: "", columns: [{ ...newColumn(), id: `${id}a`, cards: [card("Basalt")] }, { ...newColumn(), id: `${id}b`, cards: [card(other)] }] });

  it("are one label that lists each of them, until they are drawn apart", async () => {
    saveCombos(null, [two("m", "Rings"), two("n", "Power")]);
    await openPage();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Infinite mana, 2 combos" }), { key: "Enter" });
    expect(screen.getByText(/^2 of your saved combos give this/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Basalt + Power" }));
    const faint = (name: string) => screen.getByRole("button", { name }).dataset.trace;
    expect([faint("Basalt"), faint("Power"), faint("Rings")]).toEqual([undefined, undefined, "off"]);
    fireEvent.click(screen.getByRole("button", { name: "Open this combo" }));
    fireEvent.click(screen.getByRole("button", { name: "All 2 combos for this" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Merge results" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Infinite mana, combo" })).toHaveLength(2));
  });

  it("turns cards that are needed together as one on the lock", async () => {
    saveCombos(null, [{ id: "m", name: "Infinite mana", updated_at: "", columns: [{ ...newColumn("Rock"), id: "a", cards: ["Basalt", "Grim", "Key"].map(card), together: [["Grim", "Key"]] }, { ...newColumn("End"), id: "b", cards: [card("Rings")] }] }]);
    await openPage();
    openView("Combination lock");
    expect(screen.getByText("Way 1 of 2")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("group", { name: /^Rock: Basalt/ }), { key: "ArrowDown" });
    expect(screen.getByRole("group", { name: /^Rock: Grim \+ Key/ })).toBeTruthy();
    expect(screen.getByText("Way 2 of 2")).toBeTruthy();
  });
});

describe("pointing at a card on the web", () => {
  it("dims the cards it doesn't work with, until the pointer leaves", async () => {
    saveCombos(null, [{
      id: "m", name: "Infinite mana", updated_at: "",
      columns: [
        { ...newColumn("Rock"), id: "a", cards: ["Basalt", "Grim"].map(card) },
        { ...newColumn("Booster"), id: "b", cards: ["Gadgeteer", "Nyxbloom"].map(card) },
      ],
      links: [{ a: "Basalt", b: "Gadgeteer" }, { a: "Basalt", b: "Nyxbloom" }, { a: "Grim", b: "Nyxbloom" }],
    }]);
    await openPage();
    const grim = await screen.findByRole("button", { name: "Grim" });
    const faded = () => [...document.querySelectorAll<SVGElement>("[data-card][data-clash]")].map((el) => el.dataset.card);
    expect(faded()).toEqual([]);
    fireEvent.pointerOver(grim, { pointerType: "mouse" });
    expect(faded()).toEqual(["gadgeteer"]);
    fireEvent.pointerLeave(grim.closest("svg")!);
    expect(faded()).toEqual([]);
  });
});

describe("the lock's way out of a clash", () => {
  it("keeps the card that was just turned to", async () => {
    const four = (ids: string[]) => ids.map(card);
    saveCombos(null, [{
      id: "m", name: "Infinite mana", updated_at: "",
      columns: [
        { ...newColumn("Rock"), id: "a", cards: four(["Basalt", "Grim"]) },
        { ...newColumn("Booster"), id: "b", cards: four(["Gadgeteer", "Nyxbloom"]) },
      ],
      links: [{ a: "Basalt", b: "Gadgeteer" }, { a: "Basalt", b: "Nyxbloom" }, { a: "Grim", b: "Nyxbloom" }],
    }]);
    await openPage();
    openView("Combination lock");
    fireEvent.keyDown(screen.getByRole("group", { name: /^Rock: Basalt/ }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("button", { name: "Show one that works" }));
    expect(screen.getByRole("group", { name: /^Rock: Grim/ })).toBeTruthy();
    expect(screen.getByText("Way 3 of 3")).toBeTruthy();
  });
});
