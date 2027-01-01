import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WebGraph } from "../lib/web/graph";
import type { Spots } from "../lib/web/layout";
import { runLayout } from "../lib/web/runLayout";
import { layoutInput } from "../lib/web/view";

const PREFIX = "deckapp.web.at.";
/** Before cards were drawn larger. An arrangement from then is spread out to make room for them. */
const OLD_PREFIX = "deckapp.web.";
const SPREAD = 1.3;
const STEPS_BACK = 20;

function load(key: string): Spots | null {
  try {
    const now = localStorage.getItem(PREFIX + key);
    const spots = JSON.parse(now || localStorage.getItem(OLD_PREFIX + key) || "null") as Spots | null;
    if (!spots || !Object.values(spots).every((spot) => Number.isFinite(spot?.x) && Number.isFinite(spot?.y))) return null;
    return now ? spots : Object.fromEntries(Object.entries(spots).map(([id, { x, y }]) => [id, { x: x * SPREAD, y: y * SPREAD }]));
  } catch {
    return null;
  }
}

function save(key: string, spots: Spots) {
  try {
    const short = Object.entries(spots).map(([id, { x, y }]) => [id, { x: Math.round(x), y: Math.round(y) }]);
    localStorage.setItem(PREFIX + key, JSON.stringify(Object.fromEntries(short)));
  } catch {
    /* a full browser store only means it is arranged again next time */
  }
}

type Held = { key: string; spots: Spots; back: Spots[] };

/**
 * Where people left things on one web. A web seen for the first time is untangled, and what is new
 * on a known one finds its own place without moving the rest. Kept in this browser, one for each
 * web and shape of screen.
 */
export function useWebSpots(key: string, graph: WebGraph, phone: boolean, stage: () => { w: number; h: number }) {
  const [held, setHeld] = useState<Held | null>(null);
  const [working, setWorking] = useState(false);
  const turn = useRef(0);
  const input = useMemo(() => (at: { w: number; h: number }) => layoutInput(graph, at, phone), [graph, phone]);
  const now = held?.key === key ? held : null;
  const latest = useRef({ now, stage });
  useEffect(() => {
    latest.current = { now, stage };
  });

  useEffect(() => {
    const job = input(latest.current.stage());
    if (!job.nodes.length) return;
    const spots = latest.current.now?.spots ?? load(key);
    const known = spots && job.nodes.some((node) => spots[node.id]);
    const mine = ++turn.current;
    if (known && job.nodes.every((node) => spots[node.id])) {
      setHeld((was) => (was?.key === key ? was : { key, spots, back: [] }));
      setWorking(false);
      return;
    }
    setWorking(true);
    void runLayout(job, known ? spots : null).then((next) => {
      if (mine !== turn.current) return;
      save(key, next);
      setHeld({ key, spots: next, back: [] });
      setWorking(false);
    });
  }, [key, input]);

  const move = useCallback(
    (spots: Spots) => {
      setHeld((was) => ({ key, spots, back: was?.key === key ? [...was.back.slice(1 - STEPS_BACK), was.spots] : [] }));
      save(key, spots);
    },
    [key]
  );

  const undo = useCallback(() => {
    const was = latest.current.now;
    const spots = was?.back.at(-1);
    if (!was || !spots) return;
    setHeld({ ...was, spots, back: was.back.slice(0, -1) });
    save(key, spots);
  }, [key]);

  const tidy = useCallback(() => {
    const mine = ++turn.current;
    setWorking(true);
    void runLayout(input(latest.current.stage()), null).then((next) => {
      if (mine !== turn.current) return;
      move(next);
      setWorking(false);
    });
  }, [input, move]);

  return { spots: now?.spots ?? null, working, canUndo: Boolean(now?.back.length), move, undo, tidy };
}
