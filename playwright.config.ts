import { defineConfig, devices } from "@playwright/test";
import { E2E_GOATCOUNTER_CODE } from "./tests/e2e/support/analytics.ts";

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
  // The three engines behind Chrome and Edge, Firefox, and Safari (spec 8.1, D29).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}/graph-snap/`,
    reuseExistingServer: false,
    // Analytics on, so that tests/e2e/analytics.spec.ts can check what it sends (D58).
    env: { VITE_GOATCOUNTER_CODE: E2E_GOATCOUNTER_CODE },
    timeout: 120_000,
  },
});
