import { useAddTarget } from "../../hooks/useAddTarget";
import type { ScryfallCard } from "../../types/scryfallCard";
import { MinusIcon, PlusIcon } from "../ToolIcons";
import styles from "../CardInspectorModal.module.css";

export type ModalTools = {
  onAdd: () => void;
  onLess?: () => void;
  /** Copies in the target, or 1 when it only knows whether the card is in it. */
  count: number;
  single?: boolean;
  target?: string;
};

/** Add beside the card, with what the target already holds. */
export function ModalAddTools({ tools, name }: { tools: ModalTools; name: string }) {
  const { onAdd, onLess, count, single = false, target } = tools;
  const place = target ? ` to ${target}` : "";
  return (
    <div className={styles.addTools}>
      <button
        type="button"
        className={`btn-main ${styles.addBtn}`}
        disabled={single && count > 0}
        onClick={onAdd}
        aria-label={`Add ${name}${place}`}
        title={`Add${place}`}
      >
        <PlusIcon /> {single && count > 0 ? "Added" : "Add"}
      </button>
      {count > 0 ? (
        <div className={styles.addCount}>
          {onLess ? (
            <button
              type="button"
              className={`btn-icon ${styles.lessBtn}`}
              onClick={onLess}
              aria-label={single ? `Remove ${name}` : `Take one ${name} out`}
              title={single ? "Remove" : "Take one out"}
            >
              <MinusIcon />
            </button>
          ) : null}
          <span role="status">{`${single ? "" : `${count} `}in ${target ?? "this deck"}`}</span>
        </div>
      ) : null}
    </div>
  );
}

/** For pages with no add tools of their own. Shares the locked target with search. */
export function ModalAdd({ card }: { card: ScryfallCard }) {
  const adding = useAddTarget();
  return (
    <>
      <ModalAddTools
        name={card.name}
        tools={{
          onAdd: () => void adding.add(card),
          onLess: () => void adding.remove(card),
          count: adding.countOf(card),
          single: adding.single,
          target: adding.target?.name,
        }}
      />
      {adding.ui}
    </>
  );
}
