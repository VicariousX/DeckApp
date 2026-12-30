import { useEffect, useState } from "react";
import { fetchCardsByNames } from "../lib/scryfallApi";

export type CardFace = { name: string; mana: string; type: string; text: string; size: string };
export type CardText = { name: string; faces: CardFace[] | null; failed: boolean };

/** What is printed on a card, face by face. Cards seen before come from this browser. */
export function useCardText(name: string | null): CardText | null {
  const [read, setRead] = useState<CardText | null>(null);

  useEffect(() => {
    if (!name) return;
    let gone = false;
    void fetchCardsByNames([name])
      .then(({ byName }) => {
        if (gone) return;
        const card = byName.get(name.toLowerCase());
        const faces = card?.card_faces?.some((face) => face.oracle_text != null) ? card.card_faces : card ? [card] : null;
        setRead({
          name,
          failed: !card,
          faces:
            faces?.map((face) => ({
              name: face.name ?? name,
              mana: face.mana_cost ?? "",
              type: face.type_line ?? "",
              text: face.oracle_text ?? "",
              size: face.power != null && face.toughness != null ? `${face.power}/${face.toughness}` : "",
            })) ?? null,
        });
      })
      .catch(() => {
        if (!gone) setRead({ name, faces: null, failed: true });
      });
    return () => {
      gone = true;
    };
  }, [name]);

  return name ? (read?.name === name ? read : { name, faces: null, failed: false }) : null;
}
