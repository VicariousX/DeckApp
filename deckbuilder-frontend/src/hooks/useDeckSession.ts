import { useEffect, useMemo, useSyncExternalStore } from "react";
import { deckSession, type DeckSnapshotState } from "../services/deckSession";

const EMPTY: DeckSnapshotState = { detail: null, loading: false, problem: null, missing: false, canUndo: false, canRedo: false };
const noSubscription = () => () => {};
const emptySnapshot = () => EMPTY;

/** Follow one deck and keep it fresh. Edits go through the returned session. */
export function useDeckSession(deckId: string | undefined, userId: string | null, ready: boolean) {
  const session = useMemo(() => (deckId ? deckSession(deckId) : null), [deckId]);
  const state = useSyncExternalStore(session?.subscribe ?? noSubscription, session?.getSnapshot ?? emptySnapshot);

  useEffect(() => {
    if (session && ready) session.open(userId);
  }, [session, userId, ready]);

  return { session, ...state };
}
