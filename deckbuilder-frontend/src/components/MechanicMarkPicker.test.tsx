import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const db = vi.hoisted(() => ({
  mark: { id: "m1", oracle_id: "card", mechanic_id: "draw", relation: "cause", status: "locked", proposed_by: null, endorse_count: 0, flag_count: 0 },
  votes: [] as { mark_id: string; user_id: string; kind: string }[],
  markWrites: 0,
}));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1", email: "friend@example.com" } }) }));
vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    from(table: string) {
      const rows = () => (table === "card_mechanic_marks" ? [{ ...db.mark }] : []);
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        order: async () => ({ data: rows(), error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
        update: () => {
          db.markWrites += 1;
          return query;
        },
        // Stands in for the database trigger, which counts the vote.
        upsert: async (vote: { mark_id: string; user_id: string; kind: string }) => {
          db.votes.push(vote);
          if (vote.kind === "flag") db.mark.flag_count += 1;
          else db.mark.endorse_count += 1;
          return { error: null };
        },
      };
      return query;
    },
  },
}));

import { MechanicMarkPicker } from "./MechanicMarkPicker";

beforeEach(() => {
  Object.assign(db.mark, { status: "locked", endorse_count: 0, flag_count: 0 });
  db.votes = [];
  db.markWrites = 0;
});

describe("Voting on a card mark", () => {
  it("lets a signed-in person flag a locked mark and shows the new total", async () => {
    render(<MechanicMarkPicker oracleId="card" />);
    fireEvent.click(await screen.findByRole("button", { name: "Mark actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Flag 0" }));

    await screen.findByText(/^Flagged Draw\. The owner locked it/);
    expect(db.votes).toEqual([{ mark_id: "m1", user_id: "u1", kind: "flag" }]);
    fireEvent.click(screen.getByRole("button", { name: "Mark actions" }));
    expect(await screen.findByRole("menuitem", { name: "Flag 1" })).toBeTruthy();
  });

  it("leaves the totals to the database", async () => {
    db.mark.status = "proposed";
    render(<MechanicMarkPicker oracleId="card" />);
    fireEvent.click(await screen.findByRole("button", { name: "Mark actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Endorse 0" }));

    await screen.findByText("Endorsed Draw.");
    expect(db.markWrites).toBe(0);
  });
});
