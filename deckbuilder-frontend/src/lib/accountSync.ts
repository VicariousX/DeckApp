import { keepTrying } from "./retry";

/**
 * Runs one save task at a time, in order. `soon` waits for a pause in the
 * edits, and a task that returns false is tried again until it works.
 */
export class AccountSync {
  private readonly task: () => Promise<boolean>;
  private readonly delay: number;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopRetry: (() => void) | null = null;

  constructor(task: () => Promise<boolean>, delay: number) {
    this.task = task;
    this.delay = delay;
  }

  /** Resolves after the first try, whether or not it worked. */
  now = (): Promise<void> => {
    this.stop();
    return new Promise((resolve) => {
      this.stopRetry = keepTrying(() => {
        const run = this.queue.then(this.task);
        this.queue = run.catch(() => undefined);
        void this.queue.then(() => resolve());
        return run;
      });
    });
  };

  soon() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.now(), this.delay);
  }

  stop() {
    clearTimeout(this.timer);
    this.stopRetry?.();
    this.stopRetry = null;
  }
}
