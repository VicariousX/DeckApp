import { useEffect, useRef, useState } from "react";
import { useCardNameLookup } from "../hooks/useCardNames";
import { Button } from "./Button";
import { Waiting } from "./Waiting";
import styles from "../pages/DrawersPage.module.css";

type Props = {
  busy: boolean;
  /** True once the card is in, which empties the field. */
  onAdd: (name: string) => Promise<boolean>;
};

/** Adds a card to a drawer or collection by name. Goes inside an `.addRow`. */
export function QuickAdd({ busy, onAdd }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const { names, waiting } = useCardNameLookup(query, 10);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  async function add(name: string) {
    if (!name || busy) return;
    setOpen(false);
    if (await onAdd(name)) setQuery("");
  }

  return (
    <>
      <div className={styles.inputWrap} ref={wrap}>
        <input
          className={styles.input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            void add(query.trim());
          }}
          onFocus={() => setOpen(true)}
          placeholder="Quick add card…"
          aria-label="Card name"
          autoComplete="off"
          disabled={busy}
        />
        {open && waiting && (
          <div className={`${styles.suggestList} ${styles.looking}`}>
            <Waiting label="Looking up names…" />
          </div>
        )}
        {open && names.length > 0 && (
          <ul className={styles.suggestList}>
            {names.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  className={`btn-menu ${styles.suggestItem}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void add(name)}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button type="button" kind="action" className={styles.primaryBtn} disabled={busy || !query.trim()} onClick={() => void add(query.trim())}>
        {busy ? "Adding…" : "Add"}
      </Button>
    </>
  );
}
