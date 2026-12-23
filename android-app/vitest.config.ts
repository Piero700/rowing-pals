import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@web": path.resolve(__dirname, "../web/src"),
      "@supabase/supabase-js": path.resolve(__dirname, "node_modules/@supabase/supabase-js"),
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: { include: ["src/**/*.test.ts"] },
});
