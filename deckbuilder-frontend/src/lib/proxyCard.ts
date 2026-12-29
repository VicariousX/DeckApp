import type { ScryfallCard, ScryfallCardFace } from "../types/scryfallCard";
import type { ProxyFields } from "./overlayTemplates";

type FaceText = Partial<Omit<ScryfallCardFace, "object">>;

/** True for cards printed on both sides, such as transforming cards. Split and adventure cards share one side. */
export function hasBackFace(card: ScryfallCard): boolean {
  return Boolean(card.card_faces && card.card_faces.length > 1 && card.card_faces[1].image_uris);
}

function stats(face: FaceText): string {
  if (face.power != null && face.toughness != null) return `${face.power}/${face.toughness}`;
  return face.loyalty || face.defense || "";
}

/** The second half of a split or adventure card, written out under the first. */
function secondHalf(face: FaceText): string {
  const heading = [face.name, face.mana_cost].filter(Boolean).join(" ");
  return [`${heading} (${face.type_line ?? ""})`, face.oracle_text].filter(Boolean).join("\n");
}

/** The words a template can place, for one side of a card. */
export function fieldsFromCard(card: ScryfallCard, side: "front" | "back" = "front"): ProxyFields {
  const faces = card.card_faces ?? [];
  const twoSided = hasBackFace(card);
  const face: FaceText = faces[twoSided && side === "back" ? 1 : 0] ?? card;
  const rules = [face.oracle_text ?? card.oracle_text ?? ""];
  if (!twoSided) rules.push(...faces.slice(1).map(secondHalf));
  const set = (card.set ?? "").toUpperCase();
  return {
    name: face.name || card.name,
    mana: face.mana_cost ?? card.mana_cost ?? "",
    typeLine: face.type_line || card.type_line || "",
    rules: rules.filter(Boolean).join("\n\n"),
    pt: stats(face) || (twoSided ? "" : stats(card)),
    flavor: face.flavor_text || card.flavor_text || "",
    artist: face.artist || card.artist || "",
    setSymbol: set,
    watermark: face.watermark || "",
    collector: `${card.collector_number ?? ""} ${set}`.trim(),
  };
}

/** Card names from a pasted list, without counts, set codes or comments. */
export function namesFromList(raw: string): string[] {
  const names = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("//") && !line.startsWith("#"))
    .map((line) => line.replace(/^\d+\s*x?\s+/i, "").replace(/\s+\([^)]*\).*$/, "").trim())
    .filter(Boolean);
  return [...new Set(names)];
}
