import type { ScryfallCard } from "../../../types/scryfallCard";

/** What the checker needs to know about a card. */
export type CheckCard = {
  /** Oracle id: the same for every printing. */
  id: string;
  name: string;
  type: string;
  cost: string;
  /** Rules text, with a line of // between faces. */
  text: string;
  keywords: string[];
  layout: string;
};

/** A card's wording, made uniform so that one rule fits every card. */
export type Wording = {
  card: CheckCard;
  /** Rules text in small letters, without reminder text, with ~ for the card's own name. Lines match the card's. */
  text: string;
  /** The same, without the abilities it gives to other things in quotes. */
  own: string;
  /** Rules text in small letters with everything in it. */
  full: string;
  /** The type of the first face. */
  front: string;
};

export function fromScryfall(card: ScryfallCard): CheckCard | null {
  const faces = card.card_faces ?? [];
  const id = card.oracle_id ?? (faces[0] as { oracle_id?: string } | undefined)?.oracle_id;
  if (!id) return null;
  const join = (own: string | null | undefined, part: (face: (typeof faces)[number]) => string | null | undefined, by: string) =>
    own || !faces.length ? own ?? "" : faces.map((face) => part(face) ?? "").join(by);
  return {
    id: id.toLowerCase(),
    name: card.name,
    type: join(card.type_line, (face) => face.type_line, " // "),
    cost: join(card.mana_cost, (face) => face.mana_cost, " // "),
    text: join(card.oracle_text, (face) => face.oracle_text, "\n//\n"),
    keywords: card.keywords ?? [],
    layout: card.layout ?? "normal",
  };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const noReminders = (text: string) => text.replace(/ ?\([^)]*\)/g, "");

export function wording(card: CheckCard): Wording {
  let text = noReminders(card.text);
  for (const face of card.name.split(" // ")) {
    text = text.replaceAll(face, "~");
    if (face.includes(",")) {
      text = text.replaceAll(face.split(",")[0], "~");
    } else if (card.type.includes("Legendary")) {
      // "When Loran enters", on Loran of the Third Path.
      const short = face.split(/ (?:of|the|from|and|who|&) /)[0];
      const first = face.split(" ")[0];
      if (first.length > 3) text = text.replace(new RegExp(`\\b(When(?:ever)?) ${escape(first)}\\b(?= (enters|dies|attacks|deals|leaves))`, "g"), "$1 ~");
      if (short.length > 3) text = text.replace(new RegExp(`\\b(When(?:ever)?|As) ${escape(short)}\\b`, "g"), "$1 ~");
    }
  }
  text = text.replace(/\b[Tt]his (creature|artifact|enchantment|land|Vehicle|permanent|Aura|Equipment|Siege|Spacecraft)\b/g, "~").toLowerCase();
  return {
    card,
    text,
    own: text.replace(/"[^"]*"|'[^']*'(?=\.)/g, ""),
    full: card.text.toLowerCase(),
    front: card.type.split(" // ")[0],
  };
}

/** The printed line a match was found on, to show as the reason. */
export function lineAt(words: Wording, text: string, at: number): string {
  // A pattern for the start of a line may begin at the break before it.
  const line = text.slice(0, text[at] === "\n" ? at + 1 : at).split("\n").length - 1;
  return words.card.text.split("\n")[line]?.trim() ?? "";
}
