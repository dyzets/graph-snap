// @ts-check
// Runs Lighthouse CI on the build in dist/ (spec 8.1, D57); `npm run build` comes first.
// The settings and the LCP budget are in lighthouserc.json. Chrome is the Chromium that
// Playwright installs, so CI needs no second browser; CHROME_PATH overrides it.
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";

const { status } = spawnSync("npx", ["lhci", "autorun"], {
  stdio: "inherit",
  env: {
    ...process.env,
    CHROME_PATH: process.env.CHROME_PATH ?? chromium.executablePath(),
  },
});
process.exit(status ?? 1);
