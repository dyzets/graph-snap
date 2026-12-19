import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp } from "./support/app.ts";

// D15: on a phone, people view a graph and run algorithms. Nothing may stick out sideways.

const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

for (const width of [390, 320]) {
  test.describe(`${String(width)} px wide`, () => {
    test.use({ viewport: { width, height: 700 }, hasTouch: true });

    test("everything fits, at rest, during a run and when presenting", async ({
      page,
    }) => {
      await openApp(page);
      await expect(
        page.getByRole("button", { name: en.share.button }),
      ).toBeInViewport({ ratio: 1 });
      expect(await sideways(page)).toBe(0);

      await page
        .locator(".run-controls")
        .getByRole("button", { name: en.player.run })
        .tap();
      await expect(page.locator(".player-position")).toContainText("Step 1");
      expect(await sideways(page)).toBe(0);

      await page.getByRole("tab", { name: en.appearance.heading }).tap();
      await expect(page.locator(".appearance-panel")).toBeVisible();
      expect(await sideways(page)).toBe(0);

      await page.getByRole("button", { name: en.header.present }).tap();
      await expect(
        page.getByRole("button", { name: en.header.exitPresentation }),
      ).toBeVisible();
      expect(await sideways(page)).toBe(0);
    });
  });
}
