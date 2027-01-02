import type { ScryfallCard } from "../../types/scryfallCard";
import { readCard } from "../mechanics/checker/check";
import { fromScryfall, noReminders } from "../mechanics/checker/text";
import { limitsOf, type Limit } from "./limits";
import { readerOf, type Wording } from "./helps";

/** Where a card's text says what its marks say, for the page to show. */
export type Reasons = Wording & {
  /**
   * The words that make a card cause a theme, or benefit from it: the line one of these marks comes from,
   * or else one that is about the theme. Null when none were found, which doesn't make the mark wrong.
   */
  line: (card: string, theme: string, side: "cause" | "benefit", marks: string[]) => string | null;
  /** The one line a card has, if it has no more. */
  only: (card: string) => string | null;
  /** What holds back the ability on that line of the card. */
  limits: (card: string, line: string) => Limit[];
};

const clean = (line: string | undefined) => (line && noReminders(line).trim()) || null;

export function reasonsOf(cards: ScryfallCard[]): Reasons {
  const known = new Map(cards.flatMap((card) => fromScryfall(card) ?? []).map((card) => [card.id, card]));
  const reader = readerOf(
    cards.filter((card) => card.oracle_id).map((card) => {
      const faces = card.card_faces?.some((face) => face.oracle_text) ? card.card_faces : [card];
      return { id: card.oracle_id!.toLowerCase(), name: card.name, cmc: card.cmc ?? 0, power: card.power ?? faces[0]?.power, colors: card.colors ?? faces[0]?.colors, faces: faces.map((face) => ({ type: face.type_line ?? "", text: face.oracle_text ?? "" })) };
    })
  );
  const readings = new Map<string, ReturnType<typeof readCard>>();
  const readingsOf = (id: string, marks: string[]) => {
    const card = known.get(id);
    if (!card) return [];
    const key = `${id} ${marks.join()}`;
    if (!readings.has(key)) readings.set(key, readCard(card, marks));
    return readings.get(key)!;
  };
  const only = (card: string) => {
    const lines = (known.get(card)?.text ?? "").split("\n").flatMap((line) => clean(line) ?? []);
    return lines.length === 1 ? lines[0] : null;
  };
  return {
    ...reader,
    only,
    limits: (card, line) => limitsOf(clean(line) ?? "", /\b(Instant|Sorcery)\b/.test(known.get(card)?.type ?? "")),
    line: (card, theme, side, marks) => {
      const said = readingsOf(card, marks).find((reading) => reading.role === side && reading.line && marks.includes(reading.mark));
      if (said && clean(said.line)) return clean(said.line);
      const words = clean(reader.words(card, theme, side) ?? undefined);
      if (words) return words;
      // With only one thing on the card, that is what the mark is about.
      return only(card);
    },
  };
}
