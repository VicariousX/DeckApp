import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { countNewCard, newCardsIn } from "./newCards";
import { NO_PLAN, planIn, useDeckPlan, withPlan } from "./deckPlan";

const account = vi.hoisted(() => ({ value: null as unknown, down: false }));
vi.mock("./userPrefs", async (original) => ({
  ...(await original<typeof import("./userPrefs")>()),
  readPref: async () => (account.down ? { ok: false, error: "down" } : { ok: true, value: account.value }),
  writePref: async (_user: string, _column: string, value: unknown) => {
    account.value = value;
    return { error: null };
  },
}));

const goblins = { mode: "mechanic" as const, combos: [], mechanics: ["goblins"] };
const bolt = { oracle: "bolt", board: "main" as const, name: "Bolt", quantity: 1 };

beforeEach(() => {
  localStorage.clear();
  account.value = null;
  account.down = false;
});

it("shares the account's list with new cards and old search targets, and leaves them alone", () => {
  let list = withPlan(countNewCard([{ kind: "deck", id: "old" }], "d", bolt), "d", goblins);
  list = countNewCard(list, "d", bolt);
  expect(planIn(list, "d")).toEqual(goblins);
  expect(newCardsIn(list, "d")).toEqual([{ ...bolt, quantity: 2 }]);
  expect(withPlan(list, "d", NO_PLAN)).toHaveLength(2);
  expect(planIn(list, "other")).toEqual(NO_PLAN);
});

it("saves to the account and reads it back in another browser", async () => {
  const { result } = renderHook(() => useDeckPlan("me", "d"));
  act(() => result.current.save(goblins));
  await waitFor(() => expect(planIn(account.value, "d")).toEqual(goblins));
  localStorage.clear();
  const other = renderHook(() => useDeckPlan("me", "d"));
  await waitFor(() => expect(other.result.current.plan).toEqual(goblins));
});

it("keeps a choice made while the account can't be reached, and sends it later", async () => {
  account.down = true;
  const first = renderHook(() => useDeckPlan("me", "d"));
  act(() => first.result.current.save(goblins));
  await act(async () => {});
  expect(account.value).toBeNull();
  account.down = false;
  renderHook(() => useDeckPlan("me", "d"));
  await waitFor(() => expect(planIn(account.value, "d")).toEqual(goblins));
});
