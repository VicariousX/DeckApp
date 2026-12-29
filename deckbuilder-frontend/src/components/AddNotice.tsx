import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { AddTarget } from "../services/addTarget";
import { Button } from "./Button";
import { LockIcon, UnlockIcon } from "./ToolIcons";
import styles from "./AddNotice.module.css";

export type AddNoticeState = {
  text: string;
  target?: AddTarget;
  undo?: () => void;
  failed?: boolean;
  signIn?: boolean;
};

const SHOWN_MS = 6000;

/** What just happened to a card, with Undo and the lock. It leaves by itself, unless something failed. */
export function AddNotice({
  notice,
  locked,
  onToggleLock,
  onDone,
}: {
  notice: AddNoticeState;
  locked: boolean;
  onToggleLock: (target: AddTarget) => void;
  onDone: () => void;
}) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (notice.failed) return;
    const timer = window.setTimeout(() => done.current(), SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [notice, locked]);

  const { target, undo } = notice;
  return createPortal(
    <div className={`${styles.bar}${notice.failed ? ` ${styles.failed}` : ""}`} role={notice.failed ? "alert" : "status"}>
      <span className={styles.text}>{notice.text}</span>
      {undo ? (
        <Button kind="action" className={styles.button} onClick={() => { undo(); onDone(); }}>
          Undo
        </Button>
      ) : null}
      {notice.signIn ? (
        <Button kind="action" className={styles.button} to="/login">Sign in</Button>
      ) : null}
      {target && !notice.failed ? (
        <Button
          kind="action"
          className={styles.button}
          aria-pressed={locked}
          title={locked ? "Ask again on the next add" : `Send every card to ${target.name} until you unlock it`}
          onClick={() => onToggleLock(target)}
        >
          {locked ? <LockIcon /> : <UnlockIcon />}
          {locked ? "Locked" : "Lock"}
        </Button>
      ) : null}
      {notice.failed ? (
        <Button kind="icon" className={styles.close} aria-label="Dismiss" onClick={onDone}>×</Button>
      ) : null}
    </div>,
    document.body
  );
}
