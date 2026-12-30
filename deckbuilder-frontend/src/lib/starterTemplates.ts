import { normalizeElement, type OverlayElement, type OverlayTemplate } from "./overlayTemplates";
import { ROOM, type BackingStyle } from "./textBacking";

type Part = Partial<OverlayElement> & { type: OverlayElement["type"] };

/** Clear of the card's edge by about 3 mm, so printing and cutting never touch the words. */
const EDGE = 38;
const SERIF = "'Palatino Linotype', Palatino, serif";

const BARE: Partial<OverlayElement> = {
  background: "transparent",
  backgroundOpacity: 0,
  color: "#ffffff",
  fitText: true,
  padding: 0,
  fontFamily: SERIF,
  lineHeight: 1.22,
};

function starter(id: string, name: string, shared: Partial<OverlayElement>, parts: Part[]): OverlayTemplate {
  return {
    id,
    name,
    updatedAt: "",
    elements: parts.map((part, i) => normalizeElement({ ...BARE, ...(part.type === "mana" || part.type === "panel" ? {} : shared), zIndex: i + 1, id: part.type, ...part })),
  };
}

function back(style: BackingStyle, color: string, strength: number): Partial<OverlayElement> {
  const [x, y] = ROOM[style];
  return { highlightStyle: style, highlightColor: color, highlightOpacity: strength, highlightSpread: x, highlightSpreadY: y };
}
const BLOCK = { highlightMode: "block" } as const;

const MANA: Part = { type: "mana", x: 500, y: EDGE + 6, width: 750 - EDGE - 500 + 8, height: 50, fontSize: 40, textAlign: "right" };

/** Brush strokes behind white words, in the usual places. The one to reach for first. */
const painted = () =>
  starter("starter-painted", "Painted", { ...back("stroke", "#0b0b10", 0.88) }, [
    { type: "name", x: 56, y: EDGE + 4, width: 440, height: 54, fontSize: 44, fontWeight: "bold" },
    MANA,
    { type: "typeLine", x: 56, y: 716, width: 600, height: 38, fontSize: 28, fontWeight: "bold" },
    { type: "rules", ...BLOCK, x: 64, y: 776, width: 622, height: 178, fontSize: 27, verticalAlign: "top" },
    { type: "pt", x: 588, y: 970, width: 100, height: 42, fontSize: 34, fontWeight: "bold", textAlign: "center" },
  ]);

/** Dark words on torn, warm paper. */
const parchment = () =>
  starter("starter-parchment", "Parchment", { ...back("torn", "#eadfc6", 0.96), color: "#24190e" }, [
    { type: "name", x: 60, y: EDGE + 6, width: 430, height: 54, fontSize: 42, fontWeight: "bold" },
    MANA,
    { type: "typeLine", x: 60, y: 712, width: 600, height: 36, fontSize: 27, fontWeight: "bold" },
    { type: "rules", ...BLOCK, x: 64, y: 776, width: 622, height: 178, fontSize: 27, verticalAlign: "top" },
    { type: "pt", x: 588, y: 966, width: 96, height: 42, fontSize: 33, fontWeight: "bold", textAlign: "center" },
  ]);

/** Loose pools of ink, with centered words. */
const ink = () =>
  starter("starter-ink", "Ink Wash", { ...back("ink", "#0d1020", 0.9), textAlign: "center" }, [
    { type: "name", x: 60, y: EDGE + 6, width: 430, height: 54, fontSize: 42, fontWeight: "bold", textAlign: "left" },
    MANA,
    { type: "typeLine", x: 75, y: 712, width: 600, height: 36, fontSize: 27, fontStyle: "italic" },
    { type: "rules", ...BLOCK, x: 70, y: 778, width: 610, height: 172, fontSize: 27, verticalAlign: "top" },
    { type: "pt", x: 325, y: 974, width: 100, height: 38, fontSize: 32, fontWeight: "bold" },
  ]);

/** Everything sits at the bottom, so the art has the whole top of the card. */
const poster = () =>
  starter("starter-poster", "Poster", { ...back("band", "#07070c", 0.86), textShadow: "#000000" }, [
    { type: "name", x: EDGE + 6, y: 684, width: 440, height: 58, fontSize: 48, fontWeight: "bold" },
    { ...MANA, y: 690 },
    { type: "typeLine", x: EDGE + 6, y: 744, width: 640, height: 34, fontSize: 25, fontStyle: "italic", color: "#e6e2d8" },
    { type: "rules", x: EDGE + 6, y: 792, width: 662, height: 172, fontSize: 27, verticalAlign: "top" },
    { type: "pt", x: 590, y: 972, width: 116, height: 42, fontSize: 36, fontWeight: "bold", textAlign: "right" },
  ]);

/** Bars and a text box edged in the art's color, laid out like a printed card. */
const classic = () => {
  const bar = { background: "#f1ece0", backgroundOpacity: 0.93, borderSource: "art", borderWidth: 4, cornerRadius: 14 } as const;
  return starter("starter-classic", "Classic Frame", { color: "#17130d" }, [
    { type: "panel", id: "name-bar", ...bar, x: EDGE, y: EDGE, width: 674, height: 66 },
    { type: "panel", id: "type-bar", ...bar, x: EDGE, y: 640, width: 674, height: 56 },
    { type: "panel", id: "text-box", ...bar, x: EDGE + 8, y: 700, width: 658, height: 280, cornerRadius: 8 },
    { type: "name", x: EDGE + 20, y: EDGE + 8, width: 430, height: 50, fontSize: 38, fontWeight: "bold" },
    { ...MANA, y: EDGE + 10, width: 200, height: 46, fontSize: 36 },
    { type: "typeLine", x: EDGE + 20, y: 648, width: 630, height: 40, fontSize: 29, fontWeight: "bold" },
    { type: "rules", x: EDGE + 28, y: 714, width: 618, height: 246, fontSize: 30, verticalAlign: "middle" },
    { type: "pt", ...bar, x: 578, y: 954, width: 126, height: 56, fontSize: 36, fontWeight: "bold", textAlign: "center" },
  ]);
};

/** Name and type only, for basic lands and cards everyone knows. */
const minimal = () =>
  starter("starter-minimal", "Just the Art", { ...back("glow", "#000000", 0.7), textAlign: "center" }, [
    { type: "name", x: 75, y: 916, width: 600, height: 54, fontSize: 42, fontWeight: "bold" },
    { type: "typeLine", x: 75, y: 972, width: 600, height: 32, fontSize: 23, fontStyle: "italic" },
    { ...MANA },
    { type: "pt", x: 600, y: 966, width: 104, height: 42, fontSize: 32, fontWeight: "bold" },
  ]);

/** The look of the Cosmic Ink cards: a dark panel edged in the art's color, and a small footer. */
function cosmicInk(): OverlayTemplate {
  const plain = {
    background: "transparent",
    backgroundOpacity: 0,
    color: "#ffffff",
    textShadow: "#000000",
    textOutline: "#000000",
    textOutlineWidth: 2,
    lineHeight: 1.25,
  } as const;
  const panel = {
    background: "#0a0a10",
    backgroundOpacity: 0.72,
    borderSource: "art",
    borderWidth: 2,
    cornerRadius: 14,
  } as const;
  return {
    id: "cosmic-ink",
    name: "Cosmic Ink",
    updatedAt: "",
    elements: [
      normalizeElement({ ...plain, id: "name", type: "name", x: 28, y: 18, width: 480, height: 56, fontSize: 40, fontWeight: "bold", fitText: true, zIndex: 2 }),
      normalizeElement({ ...plain, id: "mana", type: "mana", x: 500, y: 18, width: 224, height: 48, fontSize: 34, textAlign: "right", zIndex: 2 }),
      normalizeElement({ ...panel, id: "panel", type: "panel", x: 36, y: 770, width: 676, height: 226, zIndex: 1 }),
      normalizeElement({ ...plain, id: "type", type: "typeLine", x: 60, y: 780, width: 620, height: 40, fontSize: 25, fontWeight: "bold", fitText: true, zIndex: 2 }),
      normalizeElement({ ...plain, id: "rules", type: "rules", x: 60, y: 818, width: 628, height: 164, fontSize: 25, fitText: true, verticalAlign: "top", textShadow: "", textOutline: "", textOutlineWidth: 0, zIndex: 2 }),
      normalizeElement({ ...plain, ...panel, id: "pt", type: "pt", x: 616, y: 976, width: 88, height: 46, fontSize: 32, fontWeight: "bold", textAlign: "center", backgroundOpacity: 0.9, cornerRadius: 10, padding: 4, zIndex: 3 }),
      normalizeElement({ ...plain, id: "footer", type: "customText", customText: "DeckApp Cosmic Ink", x: 28, y: 1000, width: 400, height: 34, fontSize: 18, colorOpacity: 0.8, zIndex: 2 }),
    ],
  };
}

const STARTERS = [painted, parchment, ink, poster, classic, minimal, cosmicInk];

/** The templates that come with the app. */
export const starterTemplates = (): OverlayTemplate[] => STARTERS.map((make) => make());

const IDS = new Set(starterTemplates().map((t) => t.id));
export const isStarter = (id: string) => IDS.has(id);

/** Starters stay in the list, in their place after your own, until someone saves their own version of one. */
export function withStarters(list: OverlayTemplate[]): OverlayTemplate[] {
  return [...list, ...starterTemplates().filter((s) => !list.some((t) => t.id === s.id))];
}
