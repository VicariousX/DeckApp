/// <reference lib="webworker" />
import { placeNew, untangle, type LayoutInput, type Spots } from "./layout";

export type LayoutJob = { id: number; input: LayoutInput; keep: Spots | null };
export type LayoutDone = { id: number; spots: Spots };

self.onmessage = (event: MessageEvent<LayoutJob>) => {
  const { id, input, keep } = event.data;
  self.postMessage({ id, spots: keep ? placeNew(input, keep) : untangle(input) } satisfies LayoutDone);
};
