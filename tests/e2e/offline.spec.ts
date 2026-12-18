import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

// Spec 8.1, D56: after the first load the app works without a network. The workers and
// lazy chunks are first fetched only after going offline here, so they must come from the
// precache rather than the HTTP cache of the first visit.

const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });
const dialog = (page: Page) => page.locator(".import-dialog");

test("after the first load the app opens, runs and imports offline", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  // The worker installs on the first visit and controls the page from the next one.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  await page.reload();
  await expect(box(page)).toBeVisible();
  expect(
    await page.evaluate(() => navigator.serviceWorker.controller !== null),
  ).toBe(true);

  // The algorithm worker.
  await paste(page, "4 2\n1 2\n2 3");
  await expect(page.locator(".graph-canvas .node")).toHaveCount(4);
  await run(page).click();
  await expect(page.locator(".player-position")).toHaveText("Step 1 / 12");

  // The importer worker.
  await page.getByRole("button", { name: en.header.importFrom }).click();
  await page.getByRole("menuitem", { name: en.importers.matrix.name }).click();
  await dialog(page)
    .getByRole("textbox", { name: en.import.paste })
    .fill("0 1 1\n1 0 0\n1 0 0");
  await dialog(page).getByRole("button", { name: en.import.submit }).click();
  await expect(page.locator(".draft-bar")).toBeVisible();
  await expect(page.locator(".graph-canvas .node")).toHaveCount(3);
});
