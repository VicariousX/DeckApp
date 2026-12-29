import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { DownIcon, FlipIcon, MinusIcon, PageIcon, PlusIcon, TrashIcon, UpIcon } from "./ToolIcons";
import styles from "./CardTools.module.css";

export type TileTools = {
  onAdd?: () => void;
  /** How many copies there are. The number can be typed over when `onCount` is given. */
  count?: number;
  onCount?: (next: number) => void;
  onLess?: () => void;
  /** A drawer's tier. It is a rank and not a number of copies, so it never takes the card out. */
  tier?: number;
  onTier?: (next: number) => void;
  /** Takes the card out whole. */
  onRemove?: () => void;
  removeLabel?: string;
};

/** A number that can be typed over. Enter or leaving it saves, Escape puts the old one back. */
export function ToolNumber({ value, min, label, prefix, className, onCommit }: {
  value: number;
  min: number;
  label: string;
  prefix?: string;
  className?: string;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);

  function commit() {
    const next = Number.parseInt(draft ?? "", 10);
    setDraft(null);
    if (cancelled.current || !Number.isFinite(next)) return;
    const wanted = Math.min(999, Math.max(min, next));
    if (wanted !== value) onCommit(wanted);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    e.stopPropagation();
    if (e.key !== "Enter" && e.key !== "Escape") return;
    cancelled.current = e.key === "Escape";
    e.currentTarget.blur();
  }

  return (
    <input
      className={className ? `${styles.number} ${className}` : styles.number}
      inputMode="numeric"
      maxLength={4}
      aria-label={label}
      title={label}
      value={draft ?? `${prefix ?? ""}${value}`}
      onFocus={(e) => {
        const input = e.currentTarget;
        cancelled.current = false;
        // The tier's "T" goes first, so that what gets selected is the number that typing replaces.
        flushSync(() => setDraft(String(value)));
        input.select();
      }}
      // The click that gave focus also places the caret, which would undo the selection.
      onClick={(e) => {
        if (draft === String(value)) e.currentTarget.select();
      }}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={onKey}
    />
  );
}

export function CardTools({ tools, name, open, layout, side, pageTo, onFlip }: {
  tools: TileTools;
  name: string;
  open: boolean;
  layout: "rail" | "tray";
  side: "right" | "left" | "inside";
  pageTo?: string;
  onFlip?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open && root.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }, [open]);

  const button = (key: string, label: string, icon: ReactNode, act: () => void, extra?: { danger?: boolean; off?: boolean }) => (
    <button
      key={key}
      type="button"
      className={`btn-icon${extra?.danger ? " is-danger" : ""} ${styles.tool}`}
      aria-label={`${label}: ${name}`}
      title={label}
      disabled={extra?.off}
      onClick={(e: MouseEvent) => {
        e.stopPropagation();
        act();
      }}
    >
      {icon}
    </button>
  );

  const { onAdd, count, onCount, onLess, tier, onTier, onRemove, removeLabel = "Remove" } = tools;
  const counted = count != null && onCount;
  const parts: ReactNode[] = [];
  const add = onAdd ? button("add", "Add", <PlusIcon />, onAdd) : null;
  const takeOne = onLess ?? (counted ? () => onCount(count - 1) : null);
  const less = count != null && takeOne ? button("less", "Take one out", <MinusIcon />, takeOne) : null;
  const number = counted ? (
    <ToolNumber key="count" value={count} min={0} label={`Copies of ${name}`} onCommit={onCount} />
  ) : count != null ? (
    <span key="count" className={`${styles.number} ${styles.fixed}`} aria-label={`${count} of ${name}`}>{count}</span>
  ) : null;
  // Up the rail is more, and so is right along the tray.
  parts.push(...(layout === "rail" ? [add, number, less] : [less, number, add]));
  if (tier != null && onTier) {
    parts.push(
      button("up", "Tier up", <UpIcon />, () => onTier(tier - 1), { off: tier <= 1 }),
      <ToolNumber key="tier" value={tier} min={1} prefix="T" label={`Tier of ${name}`} onCommit={onTier} />,
      button("down", "Tier down", <DownIcon />, () => onTier(tier + 1))
    );
  }
  if (onFlip) parts.push(button("flip", "Flip", <FlipIcon />, onFlip));
  if (pageTo) {
    parts.push(
      <Link key="page" to={pageTo} className={`btn-icon ${styles.tool}`} aria-label={`Card page: ${name}`} title="Card page">
        <PageIcon />
      </Link>
    );
  }
  if (onRemove) parts.push(button("remove", removeLabel, <TrashIcon />, onRemove, { danger: true }));
  const shown = parts.filter(Boolean);
  if (!shown.length) return null;

  return (
    <div
      ref={root}
      className={`${styles.tools} ${layout === "tray" ? styles.tray : `${styles.rail} ${styles[side]}`}${open ? ` ${styles.open}` : ""}`}
      role="group"
      aria-label={`Tools for ${name}`}
      inert={!open}
      onClick={(e) => e.stopPropagation()}
    >
      {shown}
    </div>
  );
}
