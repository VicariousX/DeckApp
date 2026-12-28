import { useCallback, useEffect, useRef } from "react";
import { keepTrying } from "../lib/retry";
import { readPref, writePref } from "../services/userPrefs";

/**
 * Keeps one preference column in step with a value the caller holds.
 *
 * `receive` gets the account's copy once it has been read, and whether the
 * value changed here in the meantime. It returns what the account should hold,
 * or undefined to leave it alone. Nothing is written before that first read, so
 * a failed load can't replace the account's copy with this browser's.
 */
export function useAccountPref<T>(
  userId: string | null,
  column: string,
  receive: (remote: unknown, changedHere: boolean) => T | undefined
): (value: T) => void {
  const ready = useRef(false);
  const changed = useRef(false);
  const latest = useRef(receive);
  useEffect(() => {
    latest.current = receive;
  });

  useEffect(() => {
    ready.current = false;
    if (!userId) return;
    let cancelled = false;
    const stop = keepTrying(async () => {
      const read = await readPref(userId, column);
      if (cancelled) return true;
      if (!read.ok) return false;
      ready.current = true;
      const send = latest.current(read.value, changed.current);
      changed.current = false;
      if (send !== undefined) void writePref(userId, column, send);
      return true;
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [userId, column]);

  return useCallback(
    (value: T) => {
      if (userId && ready.current) void writePref(userId, column, value);
      else changed.current = true;
    },
    [userId, column]
  );
}
