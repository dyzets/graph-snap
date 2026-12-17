import { expect, type Locator, type Page, test } from "@playwright/test";
import { decodeGraphJSON } from "../../src/core/graph-json.ts";
import en from "../../src/i18n/en.json" with { type: "json" };

const node = (page: Page, id: number) =>
  page.locator(`[data-node="${String(id)}"]`);

async function middle(target: Locator): Promise<{ x: number; y: number }> {
  const box = await target.locator(".node-circle").boundingBox();
  if (box === null) throw new Error("not visible");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(
  page: Page,
  from: { x: number; y: number },
  by: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 5 });
  await page.mouse.up();
}

/** Waits until force layout has stopped and its result is saved. */
const settled = (page: Page) =>
  expect(page.getByRole("contentinfo")).toContainText(en.autosave.status.saved);

async function savedPins(page: Page): Promise<boolean[]> {
  const json = await page.evaluate(() =>
    localStorage.getItem("graph-snap:graph"),
  );
  const result = decodeGraphJSON(JSON.parse(json ?? "null"));
  if (!result.ok) throw new Error(result.error.msg);
  return [...result.state.layout.values()].map(({ pinned }) => pinned);
}

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".node")).toHaveCount(6);
});

test("dragging a node moves and pins it in one undo step", async ({ page }) => {
  const start = await middle(node(page, 4));
  const other = await middle(node(page, 0));
  // Held off-center: the node must not jump to the pointer.
  await drag(page, { x: start.x + 8, y: start.y - 5 }, { x: 60, y: 90 });

  const dropped = await middle(node(page, 4));
  expect(dropped.x).toBeCloseTo(start.x + 60, 0);
  expect(dropped.y).toBeCloseTo(start.y + 90, 0);
  expect(await middle(node(page, 0))).not.toEqual(other);

  await settled(page);
  expect(await middle(node(page, 4))).toEqual(dropped);
  await expect(page.locator(".node:has(.node-pin)")).toHaveText(["5"]);
  expect(await savedPins(page)).toEqual([
    false,
    false,
    false,
    false,
    true,
    false,
  ]);

  await page.keyboard.press("Control+z");
  const undone = await middle(node(page, 4));
  expect(undone.x).toBeCloseTo(start.x, 0);
  expect(undone.y).toBeCloseTo(start.y, 0);
  await expect(page.locator(".node-pin")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+Z");
  expect((await middle(node(page, 4))).x).toBeCloseTo(dropped.x, 0);
});

test("clicking a node does not move or pin it", async ({ page }) => {
  const start = await middle(node(page, 2));
  await drag(page, start, { x: 2, y: 1 });
  expect(await middle(node(page, 2))).toEqual(start);
  await expect(button(page, en.canvas.unpinAll)).toBeDisabled();
});

test("the wheel zooms around the pointer and the background pans", async ({
  page,
}) => {
  const anchor = await middle(node(page, 1));
  const far = await middle(node(page, 4));
  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.wheel(0, -300);
  await expect
    .poll(async () => (await middle(node(page, 4))).x)
    .toBeGreaterThan(far.x + 50);
  const zoomed = await middle(node(page, 1));
  expect(zoomed.x).toBeCloseTo(anchor.x, 0);
  expect(zoomed.y).toBeCloseTo(anchor.y, 0);

  const canvas = await page.getByRole("img").boundingBox();
  if (canvas === null) throw new Error("no canvas");
  const corner = { x: canvas.x + 20, y: canvas.y + canvas.height - 100 };
  await drag(page, corner, { x: 70, y: -30 });
  const panned = await middle(node(page, 1));
  expect(panned.x).toBeCloseTo(zoomed.x + 70, 0);
  expect(panned.y).toBeCloseTo(zoomed.y - 30, 0);

  await page.keyboard.press("f");
  const fitted = await middle(node(page, 1));
  expect(fitted.x).toBeCloseTo(anchor.x, 0);
  expect(fitted.y).toBeCloseTo(anchor.y, 0);
});

test("pin all, re-layout and unpin all", async ({ page }) => {
  await button(page, en.canvas.pinAll).click();
  await expect(button(page, en.canvas.pinAll)).toBeDisabled();
  await expect(button(page, en.canvas.relayout)).toBeDisabled();

  await button(page, en.canvas.unpinAll).click();
  const before = await middle(node(page, 3));
  await button(page, en.canvas.relayout).click();
  await expect.poll(async () => middle(node(page, 3))).not.toEqual(before);

  await page.keyboard.press("Control+z");
  await expect(button(page, en.canvas.pinAll)).toBeDisabled();
});
