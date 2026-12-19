import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

// D56: a new version takes over an open tab as soon as it is installed, so the next load
// or refresh shows it; the open tab is never reloaded for it.

const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });

test("a new version takes over as soon as it is installed", async ({
  page,
}) => {
  // Playwright cannot serve the browser another sw.js to install, so this checks the
  // built one: Workbox's own calls, which do the taking over.
  const response = await page.request.get("./sw.js");
  const sw = await response.text();
  // Called when the worker starts, not only on a SKIP_WAITING message from the page.
  expect(sw).toMatch(/self\.skipWaiting\(\)\s*[,;]\s*\w+\.clientsClaim\(\)/);
});

test.describe(() => {
  // page.route cannot stop a request the service worker answers from its precache.
  test.use({ serviceWorkers: "block" });

  test("a tab that a new version took over asks for a reload when a file is gone", async ({
    page,
  }) => {
    // Stands in for the service worker that controls the page and is then replaced.
    await page.addInitScript(() => {
      const container = new EventTarget();
      Object.defineProperty(container, "controller", { value: {} });
      Object.defineProperty(navigator, "serviceWorker", { value: container });
    });
    await page.goto("./");
    await expect(box(page)).toBeVisible();
    await paste(page, "4 2\n1 2\n2 3");
    await expect(page.locator(".graph-canvas .node")).toHaveCount(4);

    await page.evaluate(() => {
      navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
    });
    // The new version no longer has the worker of this one.
    await page.route("**/*worker*", (route) => route.abort());
    await run(page).click();
    await expect(page.locator(".step-box")).toHaveText(en.app.updated);
  });
});
