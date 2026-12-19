import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp } from "./support/app.ts";

// The right column: hiding it (D61) and its Appearance tab (D62).

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
const slider = (page: Page, name: string) =>
  page.getByRole("slider", { name, exact: true });
const sidebar = (page: Page) => page.locator(".sidebar");
const circle = (page: Page) => page.locator('[data-node="0"] .node-circle');
const css = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (element, name) => getComputedStyle(element).getPropertyValue(name),
      property,
    );
const canvasWidth = (page: Page) =>
  page
    .locator(".graph-canvas")
    .evaluate((element) => element.getBoundingClientRect().width);

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(page.locator(".node")).toHaveCount(6);
});

test("hiding the column gives its room to the canvas, also after a reload", async ({
  page,
}) => {
  const before = await canvasWidth(page);
  await button(page, en.sidebar.hide).click();
  await expect(sidebar(page)).toBeHidden();
  await expect.poll(() => canvasWidth(page)).toBe(before + 340);

  await page.reload();
  await expect(button(page, en.sidebar.show)).toBeVisible();
  await expect(sidebar(page)).toBeHidden();
  await button(page, en.sidebar.show).click();
  await expect(sidebar(page)).toBeVisible();
  await expect.poll(() => canvasWidth(page)).toBe(before);
});

test("a run goes on while the column is hidden, and in presentation mode", async ({
  page,
}) => {
  await button(page, en.player.run).click();
  await button(page, en.sidebar.hide).click();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".player-position")).toContainText("Step 2 /");
  await button(page, en.header.present).click();
  await expect(sidebar(page)).toBeHidden();
  await button(page, en.sidebar.show).click();
  await expect(sidebar(page)).toBeVisible();
  await expect(page.locator(".step-box")).toContainText(/step 2/i);
});

for (const presenting of [false, true]) {
  test(`on a medium screen the rest fills the place of a hidden column${presenting ? ", presenting" : ""}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await button(page, en.sidebar.hide).click();
    if (presenting) await button(page, en.header.present).click();
    await expect
      .poll(() =>
        page.evaluate(
          (selector) => {
            const main = document.querySelector(".app-main");
            const part = document.querySelector(selector);
            if (main === null || part === null) throw new Error("not found");
            const [all, one] = [main, part].map((e) =>
              e.getBoundingClientRect(),
            );
            return one?.height === all?.height && one?.left === all?.left;
          },
          presenting ? ".app-canvas" : ".input-panel",
        ),
      )
      .toBe(true);
  });
}

test("sizes change the drawing at once, last, and can be reset", async ({
  page,
}) => {
  await tab(page, en.appearance.heading).click();
  const reset = button(page, en.appearance.reset);
  await expect(reset).toBeDisabled();
  await slider(page, en.appearance.nodeSize).fill("60");
  await slider(page, en.appearance.nodeBorder).fill("4");
  await slider(page, en.appearance.labelSize).fill("20");
  await slider(page, en.appearance.edgeWidth).fill("5");

  const expectChosen = async () => {
    await expect(circle(page)).toHaveAttribute("r", "30");
    expect(await css(page, ".node-circle", "stroke-width")).toBe("4px");
    expect(await css(page, ".node-label", "font-size")).toBe("20px");
    expect(await css(page, ".edge-line", "stroke-width")).toBe("5px");
  };
  await expectChosen();
  // They are settings, not edits of the graph.
  await expect(page.getByRole("button", { name: /^Undo/ })).toBeDisabled();

  // Changing another setting keeps them.
  await button(page, en.header.toDark).click();
  await page.reload();
  await expect(page.locator(".node")).toHaveCount(6);
  await expectChosen();

  await tab(page, en.appearance.heading).click();
  await reset.click();
  await expect(circle(page)).toHaveAttribute("r", "21");
  expect(await css(page, ".node-circle", "stroke-width")).toBe("1.5px");
  expect(await css(page, ".edge-line", "stroke-width")).toBe("2px");
  await expect(reset).toBeDisabled();
});

test("the dot grid can be turned off, also after a reload", async ({
  page,
}) => {
  const grid = () => css(page, ".graph-canvas", "background-image");
  const toggle = page.getByRole("switch", {
    name: en.appearance.dotGrid,
    exact: true,
  });
  expect(await grid()).toContain("radial-gradient");
  await tab(page, en.appearance.heading).click();
  await toggle.click();
  expect(await grid()).toBe("none");

  await page.reload();
  await expect(page.locator(".node")).toHaveCount(6);
  expect(await grid()).toBe("none");
  await tab(page, en.appearance.heading).click();
  await expect(toggle).not.toBeChecked();
  await button(page, en.appearance.reset).click();
  await expect(toggle).toBeChecked();
  expect(await grid()).toContain("radial-gradient");
});

test("edge weights have no box, on the canvas and in a picture", async ({
  page,
}) => {
  expect(await css(page, ".edge-weight rect", "stroke")).toBe("none");
  expect(await css(page, ".edge-weight rect", "fill")).toBe("rgba(0, 0, 0, 0)");
  await button(page, en.header.export).click();
  const dialog = page.getByRole("dialog", { name: en.export.heading });
  await dialog
    .getByRole("radio", { name: en.export.formats.svg, exact: true })
    .check();
  const saved = page.waitForEvent("download");
  await dialog.getByRole("button", { name: en.export.download }).click();
  const svg = await readFile(await (await saved).path(), "utf8");
  // Only the background.
  expect(svg.match(/<rect/g)).toHaveLength(1);
});

test("the arrow keys move a size or the tabs, not the step of a run", async ({
  page,
}) => {
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await tab(page, en.player.heading).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, en.appearance.heading)).toBeFocused();
  await expect(page.locator(".appearance-panel")).toBeVisible();

  await slider(page, en.appearance.nodeSize).focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider(page, en.appearance.nodeSize)).toHaveValue("44");
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
});

test("an exported picture has the chosen sizes and the color of a node", async ({
  page,
}) => {
  await tab(page, en.appearance.heading).click();
  await slider(page, en.appearance.nodeBorder).fill("4");
  const at = await circle(page).boundingBox();
  if (at === null) throw new Error("node 1 is not visible");
  await page.keyboard.down("Shift");
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await page.keyboard.up("Shift");
  await button(page, en.style.colors.red).click();

  await button(page, en.header.export).click();
  const dialog = page.getByRole("dialog", { name: en.export.heading });
  await dialog
    .getByRole("radio", { name: en.export.formats.svg, exact: true })
    .check();
  const saved = page.waitForEvent("download");
  await dialog.getByRole("button", { name: en.export.download }).click();
  const svg = await readFile(await (await saved).path(), "utf8");
  expect(svg).toMatch(
    /<circle r="21" style="fill: rgb\(215, 38, 61\); stroke: rgb\(22, 26, 33\); stroke-width: 4px/,
  );
});
