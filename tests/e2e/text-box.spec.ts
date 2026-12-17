import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };

const box = (page: Page) => page.getByRole("textbox", { name: en.input.label });
const nodes = (page: Page) => page.locator(".node");
const weights = (page: Page) => page.locator(".edge-weight");
const SAMPLE =
  "6 9\n1 2 7\n1 3 9\n1 6 14\n2 3 10\n2 4 15\n3 4 11\n3 6 2\n4 5 6\n5 6 9";

/** The whole text, one line per row. */
const text = (page: Page) =>
  box(page)
    .locator(".cm-line")
    .evaluateAll((rows) => rows.map((row) => row.textContent).join("\n"));
const expectText = (page: Page, expected: string) =>
  expect.poll(() => text(page)).toBe(expected);

/** Replaces the whole text by a real paste. */
async function paste(page: Page, value: string): Promise<void> {
  await box(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await box(page).evaluate((element, pasted) => {
    const data = new DataTransfer();
    data.setData("text/plain", pasted);
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, value);
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
});

test("shows the sample graph as text", async ({ page }) => {
  await expectText(page, SAMPLE);
});

test("pasting CP input draws it, and one undo brings back the old graph", async ({
  page,
}) => {
  await paste(page, "4 3\r\n1 2\r\n2 3\r\n3 4\r\n");
  await expect(nodes(page)).toHaveCount(4);
  await expect(weights(page)).toHaveCount(0);
  await expectText(page, "4 3\n1 2\n2 3\n3 4\n");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(nodes(page)).toHaveCount(6);
  await expectText(page, SAMPLE);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(nodes(page)).toHaveCount(4);
  await expectText(page, "4 3\n1 2\n2 3\n3 4\n");
});

test("typing updates the canvas without touching the text or the cursor", async ({
  page,
}) => {
  await paste(page, "# mine\n3 2\n1 2\n");
  await expect(nodes(page)).toHaveCount(3);
  await page.keyboard.type("2  3");
  await expect(page.locator(".edge")).toHaveCount(2);
  await page.keyboard.type("\n# end");
  await expectText(page, "# mine\n3 2\n1 2\n2  3\n# end");
});

test("undo right after typing takes back what was just typed", async ({
  page,
}) => {
  await paste(page, "2 1\n1 2");
  await expect(nodes(page)).toHaveCount(2);
  await page.waitForTimeout(1100);
  await page.keyboard.type("0");
  // Within the 150 ms before the text is read.
  await page.keyboard.press("ControlOrMeta+z");
  await expectText(page, "2 1\n1 2");
  await page.waitForTimeout(300);
  await expectText(page, "2 1\n1 2");
});

test("marks lines with errors and says why, and draws the rest", async ({
  page,
}) => {
  await paste(page, "3 3\n1 2\n2 x\n2 3");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("2 x");
  await expect(page.locator(".cm-lintRange-warning")).toHaveText("3 3");
  await expect(page.locator(".edge")).toHaveCount(2);
  await page.locator(".cm-lintRange-error").hover();
  await expect(page.locator(".cm-diagnostic-error")).toHaveText(
    '"x" is not a number.',
  );
});

test("a canvas edit writes the text again and tells about lost lines", async ({
  page,
}) => {
  await paste(page, "2 1\n1 2\noops");
  await expect(nodes(page)).toHaveCount(2);
  await page.locator('[data-node="1"]').click();
  await page.keyboard.press("Delete");
  await expectText(page, "1 0");
  await expect(page.getByRole("status")).toHaveText(en.input.linesLost);

  await page.keyboard.press("ControlOrMeta+z");
  await expectText(page, "2 1\n1 2\noops");
});

test("text that is too large keeps the graph and is marked", async ({
  page,
}) => {
  await paste(page, "5000 1\n1 2");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("5000 1");
  await expect(nodes(page)).toHaveCount(6);
});

test("on a narrow screen the text box sits above the canvas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const top = await box(page).boundingBox();
  const canvas = await page.getByRole("img").boundingBox();
  if (top === null || canvas === null) throw new Error("not visible");
  expect(canvas.y).toBeGreaterThan(top.y + top.height - 1);
  expect(canvas.width).toBeGreaterThan(380);
});
