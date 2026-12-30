import { placeNew, untangle, type LayoutInput, type Spots } from "./layout";
import type { LayoutDone, LayoutJob } from "./layout.worker";

let worker: Worker | null = null;
let last = 0;
const waiting = new Map<number, { job: LayoutJob; done: (spots: Spots) => void }>();

function here({ input, keep }: LayoutJob): Spots {
  return keep ? placeNew(input, keep) : untangle(input);
}

function start(): Worker | null {
  if (worker || typeof Worker === "undefined") return worker;
  try {
    worker = new Worker(new URL("./layout.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
  worker.onmessage = ({ data }: MessageEvent<LayoutDone>) => {
    waiting.get(data.id)?.done(data.spots);
    waiting.delete(data.id);
  };
  worker.onerror = () => {
    // The page can still do the work itself. It only holds still for a moment.
    worker?.terminate();
    worker = null;
    for (const { job, done } of waiting.values()) done(here(job));
    waiting.clear();
  };
  return worker;
}

/** Arranges the web away from the page, so nothing freezes. Pass `keep` to place only what is new. */
export function runLayout(input: LayoutInput, keep: Spots | null): Promise<Spots> {
  const job: LayoutJob = { id: ++last, input, keep };
  const at = start();
  if (!at) return Promise.resolve().then(() => here(job));
  return new Promise((done) => {
    waiting.set(job.id, { job, done });
    at.postMessage(job);
  });
}
