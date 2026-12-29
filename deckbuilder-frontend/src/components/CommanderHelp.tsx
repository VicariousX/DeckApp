import type { DeckCard } from "../types/deck";
import { couldBeCommander } from "../lib/deck/commanderChoice";
import { Button } from "./Button";
import styles from "./CommanderHelp.module.css";

type Props = {
  cards: DeckCard[];
  onChoose: () => void;
  onUse: (card: DeckCard) => void;
};

const SHOWN = 2;

/** Fills the empty commander slot: pick one by name, or use a legendary card already in the deck. */
export function CommanderHelp({ cards, onChoose, onUse }: Props) {
  const ready = cards.filter((card) => card.board === "main" && couldBeCommander(card)).slice(0, SHOWN);
  return (
    <div className={styles.help}>
      {ready.map((card) => (
        <Button key={card.id} type="button" kind="action" className={styles.btn} onClick={() => onUse(card)}>
          <span className={styles.name}>Use {card.name.split(",")[0]}</span>
        </Button>
      ))}
      <Button type="button" kind="action" className={styles.btn} onClick={onChoose}>
        {ready.length ? "Another" : "Choose a commander"}
      </Button>
    </div>
  );
}
