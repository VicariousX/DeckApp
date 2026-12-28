/**
 * After a 429, every Scryfall call waits this out instead of asking again.
 * The time is kept in localStorage, so a reload or a second tab respects it.
 * It ends on its own: Scryfall limits access for 30 seconds.
 */

const KEY = "deckapp.scryfall.pausedUntil";
const DEFAULT_MS = 30_000;
const LONGEST_MS = 5 * 60_000;

let until = read();

function read(): number {
  try {
    const stored = Number(localStorage.getItem(KEY));
    // A clock that was wrong when this was saved must not leave the app paused.
    return Number.isFinite(stored) ? Math.min(stored, Date.now() + LONGEST_MS) : 0;
  } catch {
    return 0;
  }
}

/** Seconds left in the pause, or 0 when Scryfall can be asked. */
export function scryfallPauseLeft(): number {
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

export function pauseScryfall(seconds?: number) {
  const ms = seconds && seconds > 0 ? Math.min(seconds * 1000, LONGEST_MS) : DEFAULT_MS;
  until = Math.max(until, Date.now() + ms);
  try {
    localStorage.setItem(KEY, String(until));
  } catch {
    /* ignore */
  }
}
