import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { AddNotice, type AddNoticeState } from "../components/AddNotice";
import type { TileTools } from "../components/CardTile";
import { TargetPrompt } from "../components/TargetPrompt";
import {
  changeTarget,
  loadHolding,
  lockTarget,
  noteTargetUsed,
  targetKey,
  useLockedTarget,
  type AddTarget,
  type Holding,
} from "../services/addTarget";
import { notePlacesChanged, onPlacesChanged } from "../services/places";
import type { ScryfallCard } from "../types/scryfallCard";

type Held = { key: string; holding: Holding };

/**
 * Adding cards to a deck, drawer or collection from a page that isn't one.
 *
 * An add asks where the card should go, unless a target is locked. Changes show at once and are
 * saved one at a time, so quick clicks can't overwrite each other. Put `ui` anywhere on the page.
 */
export function useAddTarget() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const locked = useLockedTarget(userId);
  const [last, setLast] = useState<AddTarget | null>(null);
  const target = userId ? locked ?? last : null;
  const [pending, setPending] = useState<ScryfallCard | null>(null);
  const [notice, setNotice] = useState<AddNoticeState | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  /** Changes on screen that are not saved yet, by target and card. */
  const [unsaved, setUnsaved] = useState<Record<string, number>>({});
  const heldNow = useRef<Held | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const keep = useCallback((next: Held | null) => {
    heldNow.current = next;
    setHeld(next);
  }, []);

  const enqueue = useCallback((work: () => Promise<void>) => {
    queue.current = queue.current.then(work).catch((e: unknown) => {
      setNotice({ text: e instanceof Error ? e.message : "Could not save.", failed: true });
    });
  }, []);

  const holdingOf = useCallback(
    async (of: AddTarget, uid: string) => {
      const key = targetKey(of);
      if (heldNow.current?.key === key) return heldNow.current.holding;
      const holding = await loadHolding(of, uid);
      keep({ key, holding });
      return holding;
    },
    [keep]
  );

  const showing = target ? targetKey(target) : "";
  useEffect(() => {
    if (!userId || !target) return;
    enqueue(async () => {
      await holdingOf(target, userId);
    });
    // The key stands for the target: a new object with the same key needs no new read.
  }, [userId, showing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Another part of the screen saved a card, so what the target holds may have changed.
  useEffect(() => {
    if (!userId || !target) return;
    let wait = 0;
    const stop = onPlacesChanged((from) => {
      if (from === queue) return;
      window.clearTimeout(wait);
      wait = window.setTimeout(() => {
        enqueue(async () => keep({ key: showing, holding: await loadHolding(target, userId) }));
      }, 300);
    });
    return () => {
      window.clearTimeout(wait);
      stop();
    };
  }, [userId, showing]); // eslint-disable-line react-hooks/exhaustive-deps

  const holding = held && held.key === showing ? held.holding : null;

  function countOf(card: ScryfallCard): number {
    if (!target) return 0;
    const saved = holding?.counts[holding.keyOf(card)] ?? 0;
    const count = Math.max(0, saved + (unsaved[`${showing} ${card.id}`] ?? 0));
    return holding?.single || target.kind === "drawer" ? Math.min(1, count) : count;
  }

  function change(to: AddTarget, card: ScryfallCard, copies: number) {
    if (!userId || !copies) return;
    const slot = `${targetKey(to)} ${card.id}`;
    const shift = (by: number) => setUnsaved((all) => ({ ...all, [slot]: (all[slot] ?? 0) + by }));
    shift(copies);
    enqueue(async () => {
      try {
        const now = await holdingOf(to, userId);
        const key = now.keyOf(card);
        const had = now.counts[key] ?? 0;
        if (now.single && copies > 0 && had) {
          setNotice({ text: `Already in ${to.name}`, target: to });
          return;
        }
        const real = copies > 0 ? (now.single ? 1 : copies) : -Math.min(had, -copies);
        if (!real) return;
        const { error } = await changeTarget(to, now, card, real, userId);
        if (error) {
          keep(null);
          setNotice({ text: `${card.name} was not saved. ${error}`, failed: true, target: to });
          await holdingOf(to, userId);
          return;
        }
        keep({ key: targetKey(to), holding: { ...now, counts: { ...now.counts, [key]: had + real } } });
        notePlacesChanged(queue);
        const board = to.kind === "deck" && to.board === "maybe" ? " maybeboard" : "";
        const several = Math.abs(real) > 1 ? `${Math.abs(real)} copies ` : "";
        setNotice(
          real > 0
            ? { text: `${several ? `Added ${several}` : "Added "}to ${to.name}${board}`, target: to, undo: () => change(to, card, -real) }
            : { text: `${several ? `Took ${several}` : "Taken "}out of ${to.name}`,
                target: to,
                // A drawer forgets the tier, so putting the card back would not undo it.
                undo: to.kind === "drawer" ? undefined : () => change(to, card, -real),
              }
        );
      } finally {
        shift(-copies);
      }
    });
  }

  /** Always false: the card may still have to wait for an answer, so the page shows nothing itself. */
  function add(card: ScryfallCard): false {
    if (!userId) setNotice({ text: "Sign in to add cards.", signIn: true });
    else if (locked) change(locked, card, 1);
    else setPending(card);
    return false;
  }

  function remove(card: ScryfallCard): false {
    if (target && countOf(card) > 0) change(target, card, -1);
    return false;
  }

  function setCount(card: ScryfallCard, count: number) {
    if (target) change(target, card, count - countOf(card));
  }

  function unlock() {
    if (userId) lockTarget(userId, null);
    setLast(null);
  }

  function toggleLock(of: AddTarget) {
    if (!userId) return;
    if (locked && targetKey(locked) === targetKey(of)) unlock();
    else lockTarget(userId, of);
  }

  const ui = (
    <>
      {pending && userId ? (
        <TargetPrompt
          userId={userId}
          card={pending}
          last={last}
          onClose={() => setPending(null)}
          onPick={(picked, lock) => {
            noteTargetUsed(picked);
            setLast(picked);
            if (lock) lockTarget(userId, picked);
            change(picked, pending, 1);
            setPending(null);
          }}
        />
      ) : null}
      {notice && !pending ? (
        <AddNotice
          notice={notice}
          locked={Boolean(notice.target && locked && targetKey(locked) === targetKey(notice.target))}
          onToggleLock={toggleLock}
          onDone={() => setNotice(null)}
        />
      ) : null}
    </>
  );

  return {
    target,
    locked,
    /** The target only knows whether a card is in it, not how many. */
    single: holding?.single ?? target?.kind === "drawer",
    countOf,
    add,
    remove,
    setCount,
    unlock,
    ui,
  };
}

/** The add, count and remove tools of a card tile. */
export function addTools(adding: ReturnType<typeof useAddTarget>, card: ScryfallCard): TileTools {
  const n = adding.countOf(card);
  const tools: TileTools = { onAdd: () => void adding.add(card) };
  if (!n) return tools;
  if (adding.single) return { ...tools, onRemove: () => void adding.remove(card), removeLabel: `Remove from ${adding.target?.name}` };
  return { ...tools, count: n, onCount: (next) => adding.setCount(card, next), onLess: () => void adding.remove(card) };
}
