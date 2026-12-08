export type FeedTune = {
  mix: number;
  colors: string[];
  skipOwned: boolean;
  commander: boolean;
};

export const DEFAULT_FEED: FeedTune = {
  mix: 45,
  colors: [],
  skipOwned: true,
  commander: true,
};

const COLORS = new Set(["W", "U", "B", "R", "G", "C"]);

export function readFeedTune(value: unknown): FeedTune {
  if (!value || typeof value !== "object") return { ...DEFAULT_FEED };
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
  };
}
