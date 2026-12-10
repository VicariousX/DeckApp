import { mechanicById } from "../mechanics/catalog";

export type FeedTune = {
  mix: number;
  colors: string[];
  skipOwned: boolean;
  commander: boolean;
  /** Mechanic id → requested percent of the feed. Empty leaves the mix alone. */
  weights: Record<string, number>;
};

export const DEFAULT_FEED: FeedTune = {
  mix: 45,
  colors: [],
  skipOwned: true,
  commander: true,
  weights: {},
};

const COLORS = new Set(["W", "U", "B", "R", "G", "C"]);

export function readWeights(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, number> = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    const percent = Math.round(Number(raw));
    if (!id || !mechanicById(id) || !Number.isFinite(percent) || percent <= 0) continue;
    out[id] = Math.min(100, percent);
  }
  return out;
}

/** Requested percents, scaled down only when they add up to more than the whole feed. */
export function effectiveWeights(weights: Record<string, number>): { id: string; requested: number; effective: number }[] {
  const rows = Object.entries(weights)
    .filter(([, percent]) => percent > 0)
    .map(([id, requested]) => ({ id, requested }));
  const sum = rows.reduce((total, row) => total + row.requested, 0);
  if (!sum) return [];
  const scale = sum > 100 ? 100 / sum : 1;
  return rows.map((row) => ({ ...row, effective: row.requested * scale }));
}

/** How many cards in a page belong to each weighted mechanic. */
export function weightSlots(weights: Record<string, number>, count: number): { id: string; slots: number }[] {
  if (count <= 0) return [];
  const exact = effectiveWeights(weights).map((row) => ({
    id: row.id,
    exact: (count * row.effective) / 100,
  }));
  const rows = exact.map((row) => ({
    id: row.id,
    slots: Math.floor(row.exact),
    frac: row.exact - Math.floor(row.exact),
  }));
  let left = Math.round(exact.reduce((total, row) => total + row.exact, 0)) - rows.reduce((total, row) => total + row.slots, 0);
  for (const row of [...rows].sort((a, b) => b.frac - a.frac)) {
    if (left <= 0) break;
    row.slots += 1;
    left -= 1;
  }
  return rows.filter((row) => row.slots > 0).map(({ id, slots }) => ({ id, slots }));
}

export function readFeedTune(value: unknown): FeedTune {
  if (!value || typeof value !== "object") return { ...DEFAULT_FEED, weights: {} };
  const raw = value as Partial<FeedTune>;
  const mix = Number(raw.mix);
  const colors = Array.isArray(raw.colors)
    ? raw.colors.map((color) => String(color).toUpperCase()).filter((color) => COLORS.has(color))
    : [];
  return {
    mix: Number.isFinite(mix) ? Math.max(0, Math.min(100, Math.round(mix))) : DEFAULT_FEED.mix,
    colors,
    skipOwned: raw.skipOwned !== false,
    commander: raw.commander !== false,
    weights: readWeights(raw.weights),
  };
}
