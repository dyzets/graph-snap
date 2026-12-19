import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { axeViolations } from "./support/axe.ts";
import { box, paste } from "./support/text-box.ts";
import { openApp, openDrawTab } from "./support/app.ts";

// Spec 8.1: WCAG 2.2 A/AA by axe-core, in every main state of the app and in both themes.
// axe only sees what is shown, so each state is opened before the scan.

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const run = (page: Page) =>
  page.locator(".run-controls").getByRole("button", { name: en.player.run });

async function expectNoViolations(page: Page): Promise<void> {
  expect(await axeViolations(page)).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test.beforeEach(async ({ page }) => {
      await openApp(page);
      await expect(box(page)).toBeVisible();
      await expect(page.locator(".graph-canvas .node")).toHaveCount(6);
    });

    test("the editor with the sample graph", async ({ page }) => {
      await expectNoViolations(page);
    });

    test("a text box line that cannot be read", async ({ page }) => {
      await paste(page, "3 2\n1 2\nx y");
      await expect(
        page.locator(".cm-lintRange-error, .cm-line-error"),
      ).not.toHaveCount(0);
      await expectNoViolations(page);
    });

    test("a node selected, with its style bar", async ({ page }) => {
      const found = await page
        .locator('[data-node="0"] .node-circle')
        .boundingBox();
      if (found === null) throw new Error("node 1 is not visible");
      await page.keyboard.down("Shift");
      await page.mouse.click(
        found.x + found.width / 2,
        found.y + found.height / 2,
      );
      await page.keyboard.up("Shift");
      await expect(page.locator(".style-bar")).toBeVisible();
      await expectNoViolations(page);
    });

    test("the player during a run", async ({ page }) => {
      await run(page).click();
      await expect(page.locator(".player-position")).toContainText("Step 1");
      await button(page, en.player.next).click();
      await button(page, en.player.next).click();
      await expectNoViolations(page);
      await button(page, en.player.last).click();
      await expectNoViolations(page);
    });

    test("the appearance tab", async ({ page }) => {
      await page.getByRole("tab", { name: en.appearance.heading }).click();
      await expect(page.locator(".appearance-panel")).toBeVisible();
      await expectNoViolations(page);
    });

    test("the draw tab, with a tool on", async ({ page }) => {
      await openDrawTab(page);
      await button(page, en.drawing.pen).click();
      await expectNoViolations(page);
    });

    test("the import menu, dialog and draft", async ({ page }) => {
      await button(page, en.header.importFrom).click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expectNoViolations(page);

      await page
        .getByRole("menuitem", { name: en.importers.textCp.name })
        .click();
      const dialog = page.locator(".import-dialog");
      await dialog
        .getByRole("textbox", { name: en.import.paste })
        .fill("3 2\n1 2\nx y\n2 3");
      await expectNoViolations(page);

      await dialog.getByRole("button", { name: en.import.submit }).click();
      await expect(page.locator(".draft-bar")).toBeVisible();
      await expectNoViolations(page);
    });

    test("the export dialog", async ({ page }) => {
      await button(page, en.header.export).click();
      await expect(
        page.getByRole("dialog", { name: en.export.heading }),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("the random graph dialog, with a number that does not fit", async ({
      page,
    }) => {
      await button(page, en.input.random).click();
      const dialog = page.getByRole("dialog", { name: en.random.heading });
      await dialog
        .getByRole("spinbutton", { name: en.random.edges })
        .fill("99");
      await expectNoViolations(page);
    });

    test("the keyboard shortcuts", async ({ page }) => {
      await button(page, en.header.shortcuts).click();
      await expect(
        page.getByRole("dialog", { name: en.shortcuts.heading }),
      ).toBeVisible();
      await expectNoViolations(page);
    });

    test("presentation mode during a run", async ({ page }) => {
      await run(page).click();
      await button(page, en.header.present).click();
      await expect(button(page, en.header.exitPresentation)).toBeVisible();
      await expectNoViolations(page);
    });
  });
}
