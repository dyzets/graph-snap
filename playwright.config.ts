import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

// e2e runs against the production build served by `vite preview`, so it sees the same
// /graph-snap/ base path and bundled assets that GitHub Pages will serve.
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: true,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${String(PORT)}/graph-snap/`,
    trace: "retain-on-failure",
  },
  // Chromium only until M4 adds Firefox and WebKit (D29).
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npx vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}/graph-snap/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
