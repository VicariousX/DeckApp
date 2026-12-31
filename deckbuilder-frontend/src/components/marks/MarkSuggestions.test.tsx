import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FakeSupabase } from "../../test/fakeSupabase";

vi.mock("../../theme/ThemeProvider", () => ({ useButtonLabels: () => ({ labels: {} }) }));
vi.mock("../../lib/scryfallProxy", () => ({
  fetchProxiedScryfall: async () =>
    new Response(JSON.stringify({ data: [{ id: "print", oracle_id: "ring", name: "Sol Ring", type_line: "Artifact", oracle_text: "{T}: Add {C}{C}.", keywords: [], layout: "normal" }] })),
}));

import MarkSuggestions from "./MarkSuggestions";

let db: FakeSupabase;
let refuse: string;

const mark = (id: string, mechanic_id: string, more: object) => ({ id, oracle_id: "ring", mechanic_id, relation: "cause", status: "proposed", source: "community", proposed_by: "friend", locked_by: null, created_at: id, ...more });

beforeEach(() => {
  refuse = "";
  db = new FakeSupabase();
  db.tables = {
    mark_settings: [{ votes_needed: 1 }],
    card_mechanic_votes: [{ mark_id: "m2", user_id: "friend", kind: "flag", created_at: "1" }],
    card_mechanic_marks: [
      mark("m1", "ramp", {}),
      mark("m2", "draw", { status: "flagged", source: "bot", proposed_by: null }),
      mark("m3", "mill", { status: "locked", source: "bot", proposed_by: null }),
    ],
  };
  db.before = ({ table, method }) => {
    if (table === refuse && method !== "GET") return { status: 500, body: { message: "The server is away" } };
    if (table === "set_votes_needed") return { status: 200, body: null };
  };
  vi.stubGlobal("fetch", db.fetch);
});
afterEach(() => vi.unstubAllGlobals());

const show = (userId: string, owner = false) => render(<MarkSuggestions userId={userId} owner={owner} onBack={() => {}} />, { wrapper: MemoryRouter });
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
const gone = (name: string) => waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());

describe("Marks waiting for votes", () => {
  it("shows suggested and questioned marks with the card, and one vote clears them", async () => {
    show("other");
    await screen.findByRole("button", { name: "Sol Ring" });
    expect(screen.queryByText("Mill")).toBeNull();
    await press("Approve Ramp on Sol Ring");
    await screen.findByText("Ramp approved on Sol Ring.");
    await press("Remove Draw on Sol Ring");
    await screen.findByText(/^Nothing is waiting/);
    await waitFor(() => expect(db.writes("card_mechanic_votes").map((item) => item.body)).toEqual([
      { mark_id: "m1", user_id: "other", kind: "endorse" },
      { mark_id: "m2", user_id: "other", kind: "flag" },
    ]));
    expect(db.writes("card_mechanic_marks")).toEqual([]);
  });

  it("asks for someone else's vote on your own", async () => {
    show("friend");
    await screen.findByRole("button", { name: "Take back Ramp on Sol Ring" });
    expect(screen.queryByRole("button", { name: /^(Approve|Deny|Keep|Remove) / })).toBeNull();
    await press("Take back Ramp on Sol Ring");
    await gone("Take back Ramp on Sol Ring");
    await waitFor(() => expect(db.writes("card_mechanic_votes")[0].body).toEqual({ mark_id: "m1", user_id: "friend", kind: "flag" }));
  });

  it("keeps a mark on the list until it has the votes", async () => {
    db.tables.mark_settings = [{ votes_needed: 2 }];
    show("other");
    await press("Approve Ramp on Sol Ring");
    await screen.findByText(/1 for, 0 against, 2 needed\. You voted to approve it\./);
    await press("Take back Ramp on Sol Ring");
    await screen.findByRole("button", { name: "Approve Ramp on Sol Ring" });
  });

  it("settles at once for the owner, and can be undone", async () => {
    show("me", true);
    await press("Deny Ramp on Sol Ring");
    await gone("Deny Ramp on Sol Ring");
    await waitFor(() => expect(db.rows("card_mechanic_marks")[0]).toMatchObject({ status: "rejected", locked_by: "me" }));
    await press("Undo");
    await screen.findByRole("button", { name: "Deny Ramp on Sol Ring" });
    expect(db.rows("card_mechanic_marks")[0]).toMatchObject({ status: "proposed", locked_by: null });
    fireEvent.change(screen.getByLabelText("Votes needed"), { target: { value: "3" } });
    await waitFor(() => expect(db.writes("set_votes_needed")[0].body).toEqual({ votes: 3 }));
  });

  it("puts a mark back when the vote isn't saved", async () => {
    refuse = "card_mechanic_votes";
    show("other");
    await press("Approve Ramp on Sol Ring");
    await screen.findByText(/^Ramp is still waiting\. The server is away/);
    expect(screen.getByRole("button", { name: "Approve Ramp on Sol Ring" })).toBeTruthy();
  });
});
