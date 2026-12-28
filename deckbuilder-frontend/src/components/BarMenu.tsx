import { useEffect, useRef, useState, type ReactNode } from "react";
import { useIsMobile } from "../hooks/useIsMobile";
import { BottomSheet } from "./BottomSheet";
import styles from "./DeckBar.module.css";

/** A button on the deck bar with a panel of settings: a popover on desktop, a sheet on phones. */
export function BarMenu({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const asSheet = useIsMobile();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open || asSheet) return;
    function onPointer(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, asSheet]);

  return (
    <div className={styles.menu} ref={root}>
      <button
        ref={button}
        type="button"
        className={styles.btn}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
      >
        {label}
        <span className={styles.chevron} aria-hidden="true" />
      </button>
      {open && asSheet && (
        <BottomSheet open onClose={close} title={label}>
          <div className={styles.menuBody}>{children(close)}</div>
        </BottomSheet>
      )}
      {open && !asSheet && (
        <div className={`${styles.popover} ${styles.menuBody}`} role="dialog" aria-label={label}>
          {children(close)}
        </div>
      )}
    </div>
  );
}
