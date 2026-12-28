import { DEFAULT_SCENE, SCENES, type Scene, type SceneStyle } from "./scene";

/** What is behind the page. "scene" is the drawn picture in `look.scene`. The two after it move. */
export type Backdrop = "plain" | "scene" | "flow" | "embers";

/** One tile in the background picker. "map" is the Image-Map, which also takes over moving between pages. */
export type BackgroundId = "plain" | SceneStyle | "flow" | "embers" | "map";

export const BACKGROUNDS: { id: BackgroundId; label: string; /** What the size slider changes. */ size?: string }[] = [
  { id: "plain", label: "Plain" },
  ...SCENES,
  { id: "flow", label: "Alive flow", size: "Size" },
  { id: "embers", label: "Embers", size: "Amount" },
  { id: "map", label: "Image-Map" },
];

export function readBackdrop(value: unknown): Backdrop | undefined {
  return value === "plain" || value === "scene" || value === "flow" || value === "embers" ? value : undefined;
}

type Saved = Record<string, unknown>;

/** Until December 2026 there were two modes. Simple had its own three backgrounds, and Studio the scenes. */
const wasSimple = (all: Saved) => all.backdrop === undefined && all.simple !== false && (all.simple === true || !!all.simpleDesign);

export function backdropFrom(all: Saved): Backdrop | undefined {
  const saved = readBackdrop(all.backdrop);
  if (saved) return saved;
  if (all.simple === false) return "scene";
  if (!wasSimple(all)) return undefined;
  if (all.simpleDesign === "blank") return "plain";
  return all.simpleDesign === "flow" ? "flow" : "scene";
}

/** Simple's soft light from the edges is the soft glow now. A Studio scene that was not showing stays away. */
export function sceneUnderSimple(all: Saved): Scene | undefined {
  return wasSimple(all) ? DEFAULT_SCENE : undefined;
}

/** Simple never showed the Image-Map, even when Studio had it on. */
export const mapWasHidden = (all: Saved) => wasSimple(all);
