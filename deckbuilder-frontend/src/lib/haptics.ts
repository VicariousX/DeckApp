const KEY = "deckapp.haptics";
const EVENT = "deckapp:haptics";

const TAPS = "button, a, [role='button'], [role='tab'], [role='menuitem'], select, summary, label, [data-haptic]";

export function hapticsEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

export function setHapticsEnabled(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeHaptics(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

function onPhone(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

export function haptic(ms = 10): void {
  if (!hapticsEnabled() || !onPhone()) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore */
  }
}

let lastTap = 0;

export function installHaptics(): void {
  let x = 0;
  let y = 0;
  window.addEventListener(
    "pointerdown",
    (e) => {
      x = e.clientX;
      y = e.clientY;
    },
    true
  );
  window.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType === "mouse") return;
      if (Math.hypot(e.clientX - x, e.clientY - y) > 14) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest || target.closest("[data-no-haptic]")) return;
      const hit = target.closest(TAPS);
      if (!hit || (hit as HTMLButtonElement).disabled) return;
      const now = Date.now();
      if (now - lastTap < 40) return;
      lastTap = now;
      haptic(8);
    },
    true
  );
}
