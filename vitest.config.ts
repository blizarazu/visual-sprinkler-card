import { defineConfig } from "vitest/config";

export default defineConfig({
  mode: "production",
  test: { environment: "jsdom", include: ["test/**/*.test.ts"] },
});
