/**
 * Persists the inspector modal's "image shown" preference across opens
 * without a module-level mutable that other systems have to know about.
 */
const KEY = "deckapp.inspector.imageShown";

export function readImageShown(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v === null) return true;
    return v !== "0";
  } catch {
    return true;
  }
}

export function writeImageShown(shown: boolean) {
  try {
    localStorage.setItem(KEY, shown ? "1" : "0");
  } catch {
    /* ignore */
  }
}

const WIDTH_KEY = "deckapp.stage.inspectorWidth";
const HEIGHT_KEY = "deckapp.stage.inspectorHeight";

export function readInspectorSpan(kind: "width" | "height", fallback: number) {
  try {
    const n = Number(localStorage.getItem(kind === "width" ? WIDTH_KEY : HEIGHT_KEY));
    return Number.isFinite(n) && n > 80 ? n : fallback;
  } catch {
    return fallback;
  }
}

export function writeInspectorSpan(kind: "width" | "height", value: number) {
  try {
    localStorage.setItem(kind === "width" ? WIDTH_KEY : HEIGHT_KEY, String(Math.round(value)));
  } catch {
    /* ignore */
  }
}
