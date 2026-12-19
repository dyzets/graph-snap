import { expect, type Locator, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const present = (page: Page) => button(page, en.header.present);
const exit = (page: Page) => button(page, en.header.exitPresentation);
const circle = (page: Page, id: number) =>
  page.locator(`[data-node="${String(id)}"] .node-circle`);

async function boxOf(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) throw new Error("not visible");
  return found;
}

async function middle(locator: Locator) {
  const { x, y, width, height } = await boxOf(locator);
  return { x: x + width / 2, y: y + height / 2 };
}

// Wide enough that the sample graph is drawn at its normal size in both modes.
test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
  await expect(page.locator(".node")).toHaveCount(6);
  await expect(page.getByRole("contentinfo")).toContainText(
    en.autosave.status.saved,
  );
});

test("hides the editing parts and makes the rest 1.25× larger", async ({
  page,
}) => {
  const heading = page.locator("#algorithm-heading");
  const before = {
    node: (await boxOf(circle(page, 0))).width,
    heading: (await boxOf(heading)).height,
    canvas: (await boxOf(page.getByRole("img"))).width,
  };

  await present(page).click();
  for (const hidden of [
    box(page),
    page.getByRole("contentinfo"),
    page.locator(".canvas-hint"),
    button(page, en.header.export),
    button(page, en.share.button),
    page.getByRole("button", { name: en.header.shortcuts }),
    page.getByRole("button", { name: /^Undo/ }),
  ]) {
    await expect(hidden).toBeHidden();
  }
  await expect(
    page.getByRole("button", { name: en.header.toDark }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: en.canvas.relayout }),
  ).toBeVisible();
  await expect(page.locator(".player-bar")).toBeVisible();

  await expect(async () => {
    const width = (await boxOf(circle(page, 0))).width;
    expect(width / before.node).toBeCloseTo(1.25, 2);
  }).toPass();
  expect((await boxOf(heading)).height / before.heading).toBeCloseTo(1.25, 1);
  expect((await boxOf(page.getByRole("img"))).width).toBeGreaterThan(
    before.canvas,
  );

  await exit(page).click();
  await expect(box(page)).toBeVisible();
  await expect(present(page)).toBeVisible();
  await expect(async () => {
    expect((await boxOf(circle(page, 0))).width).toBeCloseTo(before.node, 1);
  }).toPass();
});

test("Escape clears the selection first, then leaves the mode", async ({
  page,
}) => {
  await present(page).click();
  // Shift-click only selects, and leaves the pins as they are.
  const node = await middle(circle(page, 1));
  await page.keyboard.down("Shift");
  await page.mouse.click(node.x, node.y);
  await page.keyboard.up("Shift");
  await expect(page.locator(".node.selected")).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(page.locator(".node.selected")).toHaveCount(0);
  await expect(exit(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(present(page)).toBeVisible();
  await expect(box(page)).toBeVisible();
});

test("nodes follow the pointer when dragged, and undo still works", async ({
  page,
}) => {
  await present(page).click();
  await expect(exit(page)).toBeVisible();
  const from = await middle(circle(page, 0));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 30, { steps: 4 });
  await page.mouse.move(from.x + 80, from.y + 60, { steps: 4 });
  await page.mouse.up();
  // A dropped node stays under the pointer until the others have made room (D40).
  const dropped = await middle(circle(page, 0));
  expect(dropped.x).toBeCloseTo(from.x + 80, 0);
  expect(dropped.y).toBeCloseTo(from.y + 60, 0);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(async () => {
    const back = await middle(circle(page, 0));
    expect(Math.hypot(back.x - from.x, back.y - from.y)).toBeLessThan(2);
  }).toPass();
});
