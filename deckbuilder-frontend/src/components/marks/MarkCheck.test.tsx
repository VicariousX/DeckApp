import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FakeSupabase } from "../../test/fakeSupabase";

vi.mock("../../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));
const pages = vi.hoisted(() => ({ asked: [] as string[], answer: (() => null) as (page: number) => unknown }));
vi.mock("../../lib/scryfallProxy", () => ({
  fetchProxiedScryfall: async (path: string) => {
    pages.asked.push(path);
    const body = pages.answer(Number(new URLSearchParams(path.split("?")[1]).get("page")));
    return new Response(JSON.stringify(body ?? { error: "Scryfall proxy unavailable" }), { status: body ? 200 : 502 });
  },
}));

import MarkCheck from "./MarkCheck";

const card = (id: string, name: string, type_line: string, oracle_text: string) => ({ id: `print-${id}`, oracle_id: id, name, type_line, oracle_text, mana_cost: "{1}", keywords: [], layout: "normal" });
const CARDS = [
  card("a", "Blood Artist", "Creature — Vampire", "Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life."),
  card("f", "Fling", "Instant", "As an additional cost to cast this spell, sacrifice a creature.\nFling deals damage equal to the sacrificed creature's power to any target."),
  card("p", "Young Pyromancer", "Creature — Human Shaman", "Whenever you cast an instant or sorcery spell, create a 1/1 red Elemental creature token."),
  card("o", "Odd One", "Enchantment", "Players play with their shoes off."),
];

let db: FakeSupabase;
let refuse: string;

beforeEach(() => {
  pages.asked = [];
  pages.answer = () => ({ data: CARDS, total_cards: 4, has_more: false });
  refuse = "";
  db = new FakeSupabase();
  const mark = (oracle_id: string, mechanic_id: string, source = "bot") => ({ id: `${oracle_id}-${mechanic_id}`, oracle_id, mechanic_id, relation: "cause", status: "locked", source });
  db.tables = { card_mechanic_marks: [mark("f", "ramp"), mark("p", "mill", "community")], mark_decisions: [] };
  db.before = ({ table, body }) => {
    if (table === refuse) return { status: 500, body: { message: "The server is away" } };
    if (table === "save_mark_check") return { status: 200, body: (body as { changes: unknown[] }).changes.length };
    if (table === "undo_mark_check") return { status: 200, body: 1 };
    if (table === "decide_mark") return { status: 200, body: null };
    if (table === "recent_mark_checks") return { status: 200, body: [] };
  };
  vi.stubGlobal("fetch", db.fetch);
});
afterEach(() => vi.unstubAllGlobals());

async function check() {
  render(<MarkCheck onBack={() => {}} />, { wrapper: MemoryRouter });
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
  await screen.findByText("4 cards read.");
}
const part = (name: string) => within(screen.getByRole("region", { name }));
const sent = (table: string) => db.writes(table).map((item) => item.body as { check_name: string; changes: { card: string; mark: string; action: string }[] });

describe("The owner's mark check", () => {
  it("keeps clear, unsure, people's and unreadable marks apart, and changes nothing by itself", async () => {
    await check();
    expect(part("Clear").getAllByRole("checkbox").every((box) => (box as HTMLInputElement).checked)).toBe(true);
    expect((part("Needs a look").getByRole("checkbox", { name: /^Remove Ramp/ }) as HTMLInputElement).checked).toBe(false);
    expect(part("Marks people made").getByText("Mill, Cause")).toBeTruthy();
    expect(part("Can't tell").getByRole("button", { name: "Odd One" })).toBeTruthy();
    expect(sent("save_mark_check")).toEqual([]);
  });

  it("saves what is ticked as one check, and can undo it", async () => {
    await check();
    fireEvent.click(part("Needs a look").getByRole("checkbox", { name: /^Remove Ramp/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Approve \d+ marks$/ }));
    await screen.findByText(/marks saved\.$/);
    const [{ check_name, changes }] = sent("save_mark_check");
    expect(changes).toContainEqual({ card: "f", mark: "ramp", action: "remove", relation: null, now: "cause", reason: "No extra mana" });
    expect(changes.some((change) => change.card === "p" && change.mark === "mill")).toBe(false);
    expect(screen.queryByRole("region", { name: "Clear" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    await screen.findByText(/put back/);
    expect(db.writes("undo_mark_check")[0].body).toEqual({ check_name });
  });

  it("puts the list back when saving fails", async () => {
    await check();
    refuse = "save_mark_check";
    fireEvent.click(screen.getByRole("button", { name: /^Approve/ }));
    await screen.findByText("Nothing was saved. The server is away");
    expect(screen.getByRole("region", { name: "Clear" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Saved checks" })).toBeNull();
  });

  it("remembers a suggestion that isn't right", async () => {
    await check();
    fireEvent.click(part("Needs a look").getByRole("button", { name: /^Remove Ramp/ }));
    fireEvent.click(screen.getByRole("button", { name: "Not right: Remove Ramp on Fling" }));
    await waitFor(() => expect(db.writes("decide_mark").map((item) => item.body)).toEqual([{ card: "f", mark: "ramp", has: true }]));
    expect(screen.queryByRole("checkbox", { name: /Remove Ramp/ })).toBeNull();
  });

  it("keeps what it read when a page fails", async () => {
    pages.answer = (page) => (page === 1 ? { data: CARDS, total_cards: 300, has_more: true } : null);
    await check();
    await screen.findByText("Scryfall proxy unavailable");
    expect(pages.asked).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Clear" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check" })).toBeTruthy();
  });
});
