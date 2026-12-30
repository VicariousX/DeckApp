import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComboCard } from "../lib/combos";
import { applyDraft, newDraft, type LinkDraft } from "../lib/links";
import { LinkMaker } from "./LinkMaker";

vi.mock("../lib/scryfallApi", async (original) => ({
  ...(await original<typeof import("../lib/scryfallApi")>()),
  fetchAutocomplete: async (typed: string) => ({ names: typed.startsWith("sol") ? ["Sol Ring"] : [], error: null }),
  fetchNamedCard: async (name: string) =>
    name === "Sol Ring"
      ? { card: { id: "sol", oracle_id: "sol", name }, error: null }
      : { card: null, error: "No card by that name." },
}));

vi.mock("../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));

const card = (name: string): ComboCard => ({ id: name, oracle_id: name.toLowerCase(), scryfall_id: name, name, type_line: "" });

function Maker({ onSaved }: { onSaved: (draft: LinkDraft) => void }) {
  const [draft, setDraft] = useState(() => newDraft([card("Krenko")]));
  return <LinkMaker draft={draft} onChange={setDraft} onSave={() => onSaved(draft)} onClose={() => {}} nearby={[card("Krenko"), card("Skullclamp"), card("Staff")]} />;
}

describe("the link maker", () => {
  it("builds a link from the deck, by name, with a swap, a role and a result", async () => {
    const saved = vi.fn();
    render(<Maker onSaved={saved} />, { wrapper: MemoryRouter });
    const save = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save link" });
    expect(save().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Next card"), { target: { value: "clamp" } });
    fireEvent.click(await screen.findByRole("button", { name: /Skullclamp/ }));

    fireEvent.click(screen.getAllByRole("button", { name: "Add a swap" })[1]);
    const swap = screen.getByLabelText("Swap for Skullclamp");
    fireEvent.change(swap, { target: { value: "sol" } });
    fireEvent.click(await screen.findByRole("button", { name: "Sol Ring" }));
    expect(await screen.findByText("One of these two")).toBeTruthy();

    fireEvent.focus(screen.getByLabelText("Role of Krenko"));
    fireEvent.click(within(screen.getByRole("group", { name: "Roles" })).getByRole("button", { name: "Token maker" }));
    fireEvent.click(screen.getByRole("button", { name: "Infinite mana" }));
    expect(screen.getByRole("button", { name: "Combo" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Synergy" }));
    fireEvent.click(save());

    const link = applyDraft(saved.mock.calls[0][0]);
    expect(link).toMatchObject({ name: "Infinite mana", kind: "synergy" });
    expect(link.columns.map((column) => [column.label, column.cards.map((c) => c.name)])).toEqual([
      ["Token maker", ["Krenko"]],
      ["", ["Skullclamp", "Sol Ring"]],
    ]);
  });

  it("says when a name finds nothing", async () => {
    render(<Maker onSaved={() => {}} />, { wrapper: MemoryRouter });
    const box = screen.getByLabelText("Next card");
    fireEvent.change(box, { target: { value: "zzz" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(screen.getByText("No card by that name.")).toBeTruthy());
  });
});
