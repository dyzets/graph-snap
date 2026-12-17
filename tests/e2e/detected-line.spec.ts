import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, expectText, paste } from "./support/text-box.ts";

const line = (page: Page) =>
  page.getByRole("group", { name: en.detected.heading });
const header = (page: Page) => page.getByLabel(en.detected.header);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** What the line shows, such as "n m header (auto) · 1-indexed · weighted · undirected". */
const expectDetected = (page: Page, expected: string) =>
  expect
    .poll(async () => {
      const style = await header(page).locator("option:checked").textContent();
      const items = await line(page).getByRole("button").allTextContents();
      return [style, ...items].join(" · ");
    })
    .toBe(expected);

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
});

test("the header can be chosen, and goes back to automatic with new text", async ({
  page,
}) => {
  await paste(page, "3 3\n1 2\n2 3");
  await expectDetected(
    page,
    "n m header (auto) · 1-indexed · unweighted · undirected",
  );
  await header(page).selectOption(en.detected.headers.none);
  await expect(page.locator(".edge")).toHaveCount(3);
  await expectText(page, "3 3\n1 2\n2 3");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".edge")).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(page.locator(".edge")).toHaveCount(3);

  await paste(page, "2 1\n1 2");
  await expectDetected(
    page,
    "n m header (auto) · 1-indexed · unweighted · undirected",
  );
});

test("items switch the graph, keep the drawing and write the text again", async ({
  page,
}) => {
  await paste(page, "2 1\n1 2");
  await expect(page.locator(".node")).toHaveText(["1", "2"]);

  await button(page, en.detected.base1).click();
  await expectText(page, "2 1\n0 1");
  await expect(page.locator(".node")).toHaveText(["0", "1"]);
  await button(page, en.detected.unweighted).click();
  await expectText(page, "2 1\n0 1 1");
  await button(page, en.detected.undirected).click();
  await expect(page.locator(".edge-arrow")).toHaveCount(1);
  await expectDetected(
    page,
    "n m header (auto) · 0-indexed · weighted · directed",
  );

  for (let i = 0; i < 3; i++) await page.keyboard.press("ControlOrMeta+z");
  await expectText(page, "2 1\n1 2");
  await expect(page.locator(".edge-arrow")).toHaveCount(0);
});

test("the controls below do the same and show the current state", async ({
  page,
}) => {
  const directed = button(page, en.input.directed);
  const weighted = button(page, en.input.weighted);
  await expect(directed).toHaveAttribute("aria-pressed", "false");
  await directed.click();
  await expect(directed).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".edge-arrow")).toHaveCount(9);

  // Weights are hidden, not lost (D20).
  await weighted.click();
  await expect(page.locator(".edge-weight")).toHaveCount(0);
  await weighted.click();
  await expect(page.locator(".edge-weight").first()).toHaveText("7");

  await button(page, en.input.base0).click();
  await expect(button(page, en.input.base0)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".node").first()).toHaveText("0");
});
