/**
 * Spaces out single-card lookups, so a page full of cards doesn't fill the
 * backend's queue ahead of what the person does next.
 */

const MIN_GAP = 120; // ms between starts

let queue: Promise<unknown> = Promise.resolve();
let lastStart = 0;

export function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const job = queue.then(async () => {
    const wait = MIN_GAP - (Date.now() - lastStart);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastStart = Date.now();
    return run();
  });
  queue = job.catch(() => undefined);
  return job;
}
