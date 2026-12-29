import { apiUrl } from "./apiBase";

/** The card server goes to sleep after 15 quiet minutes and takes about a minute to start. */
const SLEEPS_AFTER_MS = 14 * 60 * 1000;

let asked = 0;

function wake() {
  if (document.hidden || Date.now() - asked < SLEEPS_AFTER_MS) return;
  asked = Date.now();
  void fetch(apiUrl("/api/health")).catch(() => {});
}

/** Starts the card server as soon as the site opens, or is returned to, so it is up by the first search. */
export function keepServerReady() {
  wake();
  document.addEventListener("visibilitychange", wake);
}
