import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // The second one only measures the mark rules: src/lib/mechanics/checker/README.md.
    include: ["src/**/*.test.{ts,tsx}", ...(process.env.MARK_DATA ? ["scripts/*.test.ts"] : [])],
    setupFiles: ["src/test/setup.ts"],
    env: {
      VITE_SUPABASE_URL: "https://fake.supabase.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "test-key",
    },
  },
});
