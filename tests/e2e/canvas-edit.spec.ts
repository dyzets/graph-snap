import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp, untilStill } from "./support/app.ts";

const nodes = (page: Page) => page.locator(".node");
const lines = (page: Page) => page.locator(".edge");
const weights = (page: Page) => page.locator(".edge-weight");
const editor = (page: Page) =>
  page.getByRole("textbox", { name: en.canvas.weight });

/** The middle of a node, or of an edge's weight. */
async function middle(page: Page, selector: string) {
  await untilStill(page);
  const box = await page.locator(selector).boundingBox();
  if (box === null) throw new Error(`${selector} is not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const nodeAt = (page: Page, id: number) =>
  middle(page, `[data-node="${String(id)}"] .node-circle`);
const weightAt = (page: Page, id: number) =>
  middle(page, `.edge-weight[data-edge="${String(id)}"]`);

async function emptySpot(page: Page) {
  const box = await page.getByRole("img").boundingBox();
  if (box === null) throw new Error("no canvas");
  return { x: box.x + 60, y: box.y + box.height - 60 };
}

async function shiftDrag(page: Page, from: number, to: number) {
  const a = await nodeAt(page, from);
  const b = await nodeAt(page, to);
  await page.keyboard.down("Shift");
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x, a.y - 60);
  await expect(page.locator(".new-edge")).toHaveCount(1);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".new-edge")).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(nodes(page)).toHaveCount(6);
});

test("double-click on the background adds a node there", async ({ page }) => {
  const spot = await emptySpot(page);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(nodes(page)).toHaveCount(7);
  const added = await nodeAt(page, 6);
  expect(added.x).toBeCloseTo(spot.x, 0);
  expect(added.y).toBeCloseTo(spot.y, 0);
  await page.keyboard.press("Control+z");
  await expect(nodes(page)).toHaveCount(6);
  // The browser must not select the text next to the canvas.
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("");
});

test("shift-drag adds an edge and opens its weight", async ({ page }) => {
  await shiftDrag(page, 0, 4);
  await expect(lines(page)).toHaveCount(10);
  await expect(editor(page)).toBeFocused();
  await expect(editor(page)).toHaveValue("1");
  // The old value is selected, so typing replaces it.
  await page.keyboard.type("-2.5");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toHaveCount(0);
  await expect(weights(page).last()).toHaveText("-2.5");
});

test("dropping on the same node adds a self-loop, on the background nothing", async ({
  page,
}) => {
  await shiftDrag(page, 3, 3);
  await expect(lines(page)).toHaveCount(10);
  await page.keyboard.press("Escape");
  await expect(weights(page).last()).toHaveText("1");

  const from = await nodeAt(page, 0);
  const spot = await emptySpot(page);
  await page.keyboard.down("Shift");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(spot.x, spot.y, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".new-edge")).toHaveCount(0);
  await expect(lines(page)).toHaveCount(10);
});

test("double-click on an edge edits its weight; bad input is marked and not saved", async ({
  page,
}) => {
  const at = await weightAt(page, 0);
  await page.mouse.dblclick(at.x, at.y);
  await expect(editor(page)).toHaveValue("7");
  // These keys belong to the text field now, not to the canvas.
  await page.keyboard.press("Backspace");
  await page.keyboard.type("f");
  await expect(nodes(page)).toHaveCount(6);
  await expect(editor(page)).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(weights(page).first()).toHaveText("7");

  await page.mouse.dblclick(at.x, at.y);
  await editor(page).fill("12");
  const spot = await emptySpot(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(weights(page).first()).toHaveText("12");
});

test("click selects, and Delete removes a node with its edges or one edge", async ({
  page,
}) => {
  const node = await nodeAt(page, 2);
  await page.mouse.click(node.x, node.y);
  await expect(page.locator(".node.selected")).toHaveText("3");
  await page.keyboard.press("Delete");
  // Node 3 had 4 edges, and the nodes after it move up by one.
  await expect(nodes(page)).toHaveText(["1", "2", "3", "4", "5"]);
  await expect(lines(page)).toHaveCount(5);
  await page.keyboard.press("Control+z");
  await expect(lines(page)).toHaveCount(9);

  const edge = await weightAt(page, 4);
  await page.mouse.click(edge.x, edge.y);
  await expect(page.locator(".edge.selected")).toHaveCount(1);
  await page.keyboard.press("Backspace");
  await expect(weights(page)).toHaveText("7 9 14 10 11 2 6 9".split(" "));
});

test("Escape or a click on the background clears the selection", async ({
  page,
}) => {
  const selected = page.locator(".selected");
  const node = await nodeAt(page, 1);
  await page.mouse.click(node.x, node.y);
  await expect(selected).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(selected).toHaveCount(0);

  await page.mouse.click(node.x, node.y);
  await expect(selected).toHaveCount(1);
  const spot = await emptySpot(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(selected).toHaveCount(0);
  await page.keyboard.press("Delete");
  await expect(nodes(page)).toHaveCount(6);
});

test("Backspace with nothing selected does not leave the page", async ({
  page,
}) => {
  const url = page.url();
  await page.keyboard.press("Backspace");
  await expect(nodes(page)).toHaveCount(6);
  expect(page.url()).toBe(url);
});

test("undo during a drag drops the drag", async ({ page }) => {
  const spot = await emptySpot(page);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(nodes(page)).toHaveCount(7);
  const from = await nodeAt(page, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y);
  await page.keyboard.press("Control+z");
  await page.mouse.move(from.x + 60, from.y);
  await page.mouse.up();
  await expect(nodes(page)).toHaveCount(6);
  await expect(page.locator(".node-pin")).toHaveCount(0);
});
