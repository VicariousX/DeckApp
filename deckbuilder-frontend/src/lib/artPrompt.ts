import type { ScryfallCard } from "../types/scryfallCard";
import { fieldsFromCard } from "./proxyCard";

const COLOR_PALETTE: Record<string, string> = {
  W: "warm gold, ivory and soft cream",
  U: "deep cobalt and ocean teal",
  B: "charcoal, deep violet-black and muted plum",
  R: "ember red, burnt orange and warm gold",
  G: "forest green, moss and earth brown",
  C: "platinum, graphite and void tones, never reading as white",
};

export function paletteFromCard(card: { color_identity?: string[]; colors?: string[] }): string {
  const colors = card.color_identity?.length ? card.color_identity : card.colors ?? [];
  if (!colors.length) return COLOR_PALETTE.C;
  return colors.map((c) => COLOR_PALETTE[c] || c).join(", ");
}

/** A first description to draw from: what the card is, in plain words. */
export function describeCard(card: ScryfallCard, side: "front" | "back" = "front"): string {
  const { name, typeLine, rules } = fieldsFromCard(card, side);
  const [types, subtypes = ""] = typeLine.split("//")[0].split(/\s+[—-]\s+/).map((part) => part.trim());
  const kind = subtypes.toLowerCase();
  if (/creature|planeswalker/i.test(types)) {
    const flying = /creature/i.test(types) && /(^|[\n,] ?)flying\b/i.test(rules) ? ", in flight" : "";
    return kind ? `${name}, ${kind}${flying}` : `${name}${flying}`;
  }
  if (/land/i.test(types)) return `${name}, a place${kind ? `, ${kind}` : ""}`;
  if (/instant|sorcery/i.test(types)) return `${name}, a spell at the moment it is cast`;
  if (/artifact/i.test(types)) return `${name}, a magical ${kind || "object"}`;
  return `${name}, a lasting magical effect${kind ? `, ${kind}` : ""}`;
}

/** Where the camera is. Asked for in the first picture, because a change can't move the camera well. */
export const VIEWS = [
  { id: "", name: "Any view", words: "" },
  { id: "full", name: "Full figure", words: "Full body visible from head to feet, centered, with space above the head and around the figure" },
  { id: "words", name: "Room for words below", words: "The subject is large and fills the upper two thirds of the picture, complete from top to bottom. Under it, dark misty ground fills the whole bottom third of the picture, with nothing else there" },
  { id: "close", name: "Close up", words: "Close view of the head and shoulders, whole head in the frame, centered" },
  { id: "wide", name: "Wide scene", words: "Wide view of the whole scene with great depth, the subject clearly visible in the middle" },
  { id: "low", name: "From below", words: "Worm's-eye view from the ground looking steeply up at the subject, towering over the viewer, strong foreshortening" },
  { id: "high", name: "From above", words: "Bird's-eye view from high above looking steeply down at the subject, strong foreshortening" },
] as const;

const PLAIN_STYLE = "Painted fantasy card illustration, rich brushwork, dramatic light, full-bleed, no text, no letters, no card frame, no border";

export function artPrompt(what: string, view: string, style: { prefix: string; suffix: string } | undefined, palette: string): string {
  return [style?.prefix, what, VIEWS.find((v) => v.id === view)?.words, style ? style.suffix : PLAIN_STYLE]
    .map((part) => (part ?? "").replaceAll("{PALETTE}", palette).trim().replace(/\.$/, ""))
    .filter(Boolean)
    .join(". ");
}
