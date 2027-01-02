import { defineConfig, devices } from "@playwright/test";
import { live } from "./tests/target.ts";
import { APP_PORT, PUBLIC_KEY, SERVER_PORT } from "./sample/ports.mjs";

const server = `http://127.0.0.1:${SERVER_PORT}`;
const app = `http://127.0.0.1:${APP_PORT}`;
const graceful = { signal: "SIGTERM", timeout: 15_000 } as const;
const frontend = "../deckbuilder-frontend";
const out = "../e2e/.app";

export default defineConfig({
  testDir: "tests",
  // The real site's card server sleeps when nobody uses it and takes up to a minute to wake.
  timeout: live ? 180_000 : 45_000,
  expect: { timeout: live ? 75_000 : 8_000 },
  fullyParallel: !live,
  // The real account is one person, so its tests take turns.
  workers: live ? 1 : process.env.CI ? 2 : undefined,
  forbidOnly: Boolean(process.env.CI),
  // A test that only sometimes passes should be seen, so nothing is tried twice.
  retries: 0,
  // Reports and traces write down what was typed, which on the real site includes the password.
  reporter: live || !process.env.CI ? "list" : [["list"], ["github"], ["html", { open: "never" }]],
  use: {
    actionTimeout: live ? 75_000 : 10_000,
    baseURL: live?.url ?? app,
    trace: live ? "off" : "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", testIgnore: /phone/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
    { name: "phone", testMatch: /phone/, use: { ...devices["Pixel 7"] } },
  ],
  webServer: live
    ? undefined
    : [
        {
          command: "node sample/server.mjs",
          url: `${server}/api/health`,
          timeout: 180_000,
          gracefulShutdown: graceful,
          stdout: "ignore",
          stderr: "pipe",
        },
        {
          command: `npx vite build --outDir ${out} --emptyOutDir --logLevel error && npx vite preview --outDir ${out} --host 127.0.0.1 --port ${APP_PORT} --strictPort`,
          cwd: frontend,
          url: app,
          timeout: 120_000,
          gracefulShutdown: graceful,
          env: { VITE_SUPABASE_URL: server, VITE_SUPABASE_PUBLISHABLE_KEY: PUBLIC_KEY, VITE_API_URL: "", VITE_API_PROXY_TARGET: server },
        },
      ],
});
