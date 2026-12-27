import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
    env: {
      VITE_SUPABASE_URL: "https://fake.supabase.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "test-key",
    },
  },
});
