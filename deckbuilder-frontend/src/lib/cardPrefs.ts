import { useSyncExternalStore } from "react";

/** How cards behave across the site. Kept in this browser, since a phone and a desktop can want different things. */
export type CardPrefs = {
  /** Where a card's tools slide out. */
  tools: "rail" | "tray";
  /** Go over cards added from other pages when their deck is next opened. */
  reviewNew: boolean;
  /** Mark those cards in the deck during that visit. */
  markNew: boolean;
  /** Where a deck shows its commander: first in the list, behind the deck's name, or in a banner. */
  commandZone: "group" | "header" | "banner";
};

const KEY = "deckapp.cardPrefs";
const EVENT = "deckapp:cardPrefs";
const DEFAULTS: CardPrefs = { tools: "rail", reviewNew: true, markNew: true, commandZone: "group" };

let raw: string | null = null;
let current = DEFAULTS;

export function getCardPrefs(): CardPrefs {
  try {
    const text = localStorage.getItem(KEY);
    if (text !== raw) {
      raw = text;
      const saved = (text ? JSON.parse(text) : {}) as Partial<CardPrefs>;
      current = {
        tools: saved.tools === "tray" ? "tray" : "rail",
        reviewNew: saved.reviewNew !== false,
        markNew: saved.markNew !== false,
        commandZone: saved.commandZone === "header" || saved.commandZone === "banner" ? saved.commandZone : "group",
      };
    }
  } catch {
    /* Storage is off or unreadable, so the last known choice stands. */
  }
  return current;
}

export function setCardPrefs(patch: Partial<CardPrefs>) {
  const next = { ...getCardPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    current = next;
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(fn: () => void) {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

export function useCardPrefs() {
  return useSyncExternalStore(subscribe, getCardPrefs, () => DEFAULTS);
}
