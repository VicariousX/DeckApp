import { useState } from "react";
import { useCardNames } from "../../hooks/useCardNames";
import { Button } from "../Button";
import styles from "./Proxy.module.css";

/** Finds a card by name. Enter takes the first suggestion. */
export function CardNameField({
  value,
  label,
  placeholder = "Which card is this?",
  onPick,
}: {
  /** The card already chosen, shown until someone types. */
  value: string;
  label: string;
  placeholder?: string;
  onPick: (name: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const names = useCardNames(typed ?? "", 8);

  function pick(name: string) {
    setTyped(null);
    onPick(name);
  }

  return (
    <div
      className={styles.names}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setTyped(null);
      }}
    >
      <input
        className={styles.input}
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        value={typed ?? value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && typed?.trim()) pick(names[0] ?? typed.trim());
          if (e.key === "Escape") setTyped(null);
        }}
      />
      {typed !== null && names.length > 0 && (
        <div className={styles.nameList}>
          {names.map((name) => (
            <Button key={name} kind="menu" onClick={() => pick(name)}>
              {name}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
