import { defineConfig } from "vitest/config";

// Kept apart from vite.config.ts: tests run in Node and need neither the React plugin
// nor the GitHub Pages base path.
export default defineConfig({
  test: {
    include: ["tests/{unit,property,contract}/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/setup/fast-check.ts"],
    benchmark: {
      include: ["tests/bench/**/*.bench.ts"],
      // Vitest's module loading adds a little time, which only makes the limits stricter.
      suppressExportGetterWarnings: true,
    },
  },
});
