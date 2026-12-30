import { useEffect, useState } from "react";
import { readPref, writePref } from "./userPrefs";

/** What the owner says a deck is built around. */
export type DeckPlan = { mode: "combo" | "mechanic" | "none"; combos: string[]; mechanics: string[] };

type Entry = DeckPlan & { kind: "deck-plan"; id: string };
type Held = { plan: DeckPlan; /** Not on the account yet. */ unsent: boolean };

/** Shared with the cards waiting to be gone over (newCards.ts). Each side leaves the other's entries alone. */
const COLUMN = "search_targets";
const KEY = "deckapp.deckPlan.";
export const NO_PLAN: DeckPlan = { mode: "none", combos: [], mechanics: [] };

const words = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

export function planIn(value: unknown, deckId: string): DeckPlan {
  const entry = (Array.isArray(value) ? value : []).find((item: Partial<Entry> | null) => item?.kind === "deck-plan" && item.id === deckId) as Partial<Entry> | undefined;
  if (!entry) return NO_PLAN;
  return { mode: entry.mode === "combo" || entry.mode === "mechanic" ? entry.mode : "none", combos: words(entry.combos), mechanics: words(entry.mechanics) };
}

/** The account's list with this deck's plan in it. */
export function withPlan(value: unknown, deckId: string, plan: DeckPlan): unknown[] {
  const others = (Array.isArray(value) ? value : []).filter((item: Partial<Entry> | null) => !(item?.kind === "deck-plan" && item.id === deckId));
  const empty = plan.mode === "none" && !plan.combos.length && !plan.mechanics.length;
  return empty ? others : [...others, { kind: "deck-plan", id: deckId, ...plan }];
}

function readHeld(deckId: string): Held {
  try {
    const held = JSON.parse(localStorage.getItem(KEY + deckId) || "null") as Held | null;
    if (held?.plan) return { plan: planIn([{ ...held.plan, kind: "deck-plan", id: deckId }], deckId), unsent: Boolean(held.unsent) };
  } catch {
    /* read from the account instead */
  }
  return { plan: NO_PLAN, unsent: false };
}

function hold(deckId: string, held: Held) {
  try {
    localStorage.setItem(KEY + deckId, JSON.stringify(held));
  } catch {
    /* it still goes to the account */
  }
}

let running: Promise<unknown> = Promise.resolve();

/** Sends what is waiting for this deck, or else takes what the account has. Null when it can't be reached. */
function sync(userId: string, deckId: string): Promise<DeckPlan | null> {
  const run = running.then(async () => {
    const read = await readPref(userId, COLUMN);
    if (!read.ok) return null;
    const held = readHeld(deckId);
    if (!held.unsent) {
      const plan = planIn(read.value, deckId);
      hold(deckId, { plan, unsent: false });
      return plan;
    }
    const { error } = await writePref(userId, COLUMN, withPlan(read.value, deckId, held.plan));
    // A newer change made meanwhile has its own turn after this one.
    if (!error && JSON.stringify(readHeld(deckId).plan) === JSON.stringify(held.plan)) hold(deckId, { plan: held.plan, unsent: false });
    return readHeld(deckId).plan;
  });
  running = run.catch(() => undefined);
  return run.catch(() => null);
}

export function useDeckPlan(userId: string | null, deckId: string) {
  const [state, setState] = useState({ deckId, plan: readHeld(deckId).plan });
  if (state.deckId !== deckId) setState({ deckId, plan: readHeld(deckId).plan });

  useEffect(() => {
    if (!userId) return;
    let gone = false;
    void sync(userId, deckId).then((plan) => {
      if (plan && !gone) setState({ deckId, plan: readHeld(deckId).plan });
    });
    return () => {
      gone = true;
    };
  }, [userId, deckId]);

  function save(plan: DeckPlan) {
    hold(deckId, { plan, unsent: Boolean(userId) });
    setState({ deckId, plan });
    if (userId) void sync(userId, deckId);
  }
  return { plan: state.plan, save };
}
