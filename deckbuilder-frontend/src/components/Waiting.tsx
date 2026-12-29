import { useEffect, useState } from "react";
import styles from "./Waiting.module.css";

/** Longer than a normal lookup takes, so past this the card server is most likely starting up. */
const SLOW_MS = 5000;

type Props = {
  label: string;
  /** Said once the wait is unusually long. */
  slow?: string;
  className?: string;
};

/** Says that something is on its way, and why when it takes long. */
export function Waiting({
  label,
  slow = "Still on it. After a quiet spell the card lookup needs up to a minute to start.",
  className = "",
}: Props) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <p className={`${styles.waiting} ${className}`} role="status">
      <span className={styles.spinner} aria-hidden />
      <span>{late ? slow : label}</span>
    </p>
  );
}
