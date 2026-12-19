import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp, openDrawTab } from "./support/app.ts";
import { box } from "./support/text-box.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const strokes = (page: Page) => page.locator(".graph-canvas .stroke");
const saved = (page: Page) =>
  expect(page.getByRole("contentinfo")).toContainText(en.autosave.status.saved);

/** Draws, erases or pans along a line; positions are parts of the canvas. */
async function drag(
  page: Page,
  from: readonly [number, number],
  to: readonly [number, number],
  hold = 0,
) {
  const area = await page.locator(".graph-canvas").boundingBox();
  if (area === null) throw new Error("no canvas");
  const at = ([x, y]: readonly [number, number]) =>
    [area.x + x * area.width, area.y + y * area.height] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.waitForTimeout(hold);
  await page.mouse.move(...at(to), { steps: 8 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
  await expect(page.locator(".node")).toHaveCount(6);
  await saved(page);
});

test("draws with the pen, erases, clears, and undoes each", async ({
  page,
}) => {
  const clear = button(page, en.drawing.clear);
  await openDrawTab(page);
  await expect(clear).toBeDisabled();
  await button(page, en.drawing.pen).click();
  // Over the nodes too, which stay where they are.
  const node = page.locator('[data-node="0"]');
  const place = await node.getAttribute("transform");
  await drag(page, [0.05, 0.1], [0.95, 0.1]);
  await page.getByRole("radio", { name: "Dark red", exact: true }).check();
  await expect(button(page, en.drawing.pen)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await drag(page, [0.05, 0.2], [0.95, 0.9]);
  await expect(strokes(page)).toHaveCount(2);
  await expect(strokes(page).nth(1)).toHaveCSS("stroke", "rgb(153, 0, 1)");
  expect(await node.getAttribute("transform")).toBe(place);

  await button(page, en.drawing.eraser).click();
  await drag(page, [0.3, 0.04], [0.3, 0.15]);
  await expect(strokes(page)).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(strokes(page)).toHaveCount(2);

  await clear.click();
  await expect(strokes(page)).toHaveCount(0);
  await expect(page.locator(".node")).toHaveCount(6);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(strokes(page)).toHaveCount(2);
});

test("dragging on the canvas selects nothing", async ({ page }) => {
  // A browser drags a selection away instead of passing the pointer on, so the next line
  // would stop after its first points.
  const canvas = page.locator(".graph-canvas");
  await openDrawTab(page);
  await button(page, en.drawing.pen).click();
  await drag(page, [0.05, 0.1], [0.95, 0.9]);
  expect(await page.evaluate(() => getSelection()?.type)).not.toBe("Range");

  // Nor is the page dragged away when all of it is selected. On a Mac, browsers only do
  // that after the pointer was held still.
  await page.evaluate(() => {
    getSelection()?.selectAllChildren(document.body);
  });
  await drag(page, [0.05, 0.9], [0.95, 0.1], 400);
  await expect(strokes(page)).toHaveCount(2);
  const [first, second] = await strokes(page).evaluateAll((lines) =>
    lines.map((line) => line.getBoundingClientRect().width),
  );
  expect(second).toBeCloseTo(first ?? 0, 0);
  await expect(canvas).toHaveCSS("-webkit-user-select", "none");
});

test("a drawing survives a reload and is in the picture", async ({ page }) => {
  await openDrawTab(page);
  await button(page, en.drawing.pen).click();
  await drag(page, [0.1, 0.1], [0.9, 0.1]);
  await expect(strokes(page)).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).not.toContainText(
    en.autosave.status.pending,
  );
  await page.reload();
  await expect(strokes(page)).toHaveCount(1);

  await button(page, en.header.export).click();
  const dialog = page.getByRole("dialog", { name: en.export.heading });
  await dialog
    .getByRole("radio", { name: en.export.formats.svg, exact: true })
    .check();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: en.export.download }).click();
  const svg = await readFile(await (await download).path(), "utf8");
  expect(svg).toMatch(/<path[^>]*stroke-linecap: round/);
});

test("a tool is put away when its tab is left or hidden", async ({ page }) => {
  const pen = button(page, en.drawing.pen);
  const canvas = page.locator(".graph-canvas");
  await openDrawTab(page);
  await pen.click();
  await expect(canvas).toHaveClass(/tool-pen/);
  await page.getByRole("tab", { name: en.player.heading }).click();
  await expect(canvas).not.toHaveClass(/tool-pen/);

  await openDrawTab(page);
  await expect(pen).toHaveAttribute("aria-pressed", "false");
  await pen.click();
  await button(page, en.sidebar.hide).click();
  await expect(canvas).not.toHaveClass(/tool-pen/);
});

test("the canvas fills the screen and comes back", async ({ page }) => {
  const isFull = () =>
    page.evaluate(() => document.fullscreenElement?.className);
  await button(page, en.canvas.full).click();
  await expect.poll(isFull).toContain("app-canvas");
  await expect(page.locator(".node")).toHaveCount(6);
  await button(page, en.canvas.exitFull).click();
  await expect.poll(isFull).toBeUndefined();
});

test("Clear takes a run off the canvas and keeps the algorithm", async ({
  page,
}) => {
  const controls = page.locator(".run-controls");
  const clear = controls.getByRole("button", { name: en.player.clear });
  await expect(clear).toBeDisabled();
  await controls.getByRole("button", { name: en.player.run }).click();
  await button(page, en.player.last).click();
  await expect(page.locator(".node.run-finished")).not.toHaveCount(0);
  await clear.click();
  await expect(page.locator(".graph-drawing.running")).toHaveCount(0);
  await expect(page.locator(".node.run-finished")).toHaveCount(0);
  await expect(clear).toBeDisabled();
  await expect(
    controls.getByRole("button", { name: en.player.run }),
  ).toBeEnabled();
});

test("the text box takes names, and the user can switch back", async ({
  page,
}) => {
  await box(page).fill("Hanoi Hue 5\nHue Vinh 3");
  const labels = page.locator(".graph-canvas .node-label");
  await expect(labels).toHaveText(["Hanoi", "Hue", "Vinh"]);
  await expect(button(page, en.detected.names)).toBeVisible();
  await expect(button(page, en.input.base0)).toBeDisabled();

  // A new name on the canvas goes into the text.
  const at = await page.locator('[data-node="1"] .node-circle').boundingBox();
  if (at === null) throw new Error("no node");
  await page.mouse.dblclick(at.x + at.width / 2, at.y + at.height / 2);
  await page.keyboard.type("Da Nang");
  await page.keyboard.press("Enter");
  await expect(box(page)).toContainText("Hanoi Da_Nang 5");

  await box(page).fill("1 2\n2 3");
  await expect(labels).toHaveText(["1", "2", "3"]);
  await expect(button(page, en.detected.numbers)).toBeVisible();
});
