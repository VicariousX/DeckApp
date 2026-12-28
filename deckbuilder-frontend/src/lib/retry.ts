const DELAYS = [2_000, 5_000, 15_000, 30_000, 60_000];

/**
 * Runs `attempt` until it returns true, waiting longer each time, and again
 * whenever the connection comes back. Returns a function that stops it.
 */
export function keepTrying(attempt: () => Promise<boolean>, delays = DELAYS): () => void {
  let stopped = false;
  let running = false;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener("online", back);
  }
  async function run() {
    if (stopped || running) return;
    running = true;
    clearTimeout(timer);
    const done = await attempt().catch(() => false);
    running = false;
    if (stopped) return;
    if (done) stop();
    else if (tries < delays.length) timer = setTimeout(() => void run(), delays[tries++]);
  }
  function back() {
    tries = 0;
    void run();
  }

  window.addEventListener("online", back);
  void run();
  return stop;
}
