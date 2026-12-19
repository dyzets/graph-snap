import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const bar = (page: Page) => page.locator(".style-bar");
const labelField = (page: Page) =>
  bar(page).getByRole("textbox", { name: en.style.label });
const swatch = (page: Page, name: keyof typeof en.style.colors) =>
  bar(page).getByRole("button", { name: en.style.colors[name] });
const labels = (page: Page) => page.locator(".graph-canvas .node-label");
const circle = (page: Page, id: number) =>
  page.locator(`[data-node="${String(id)}"] .node-circle`);
const fill = (page: Page, id: number) =>
  circle(page, id).evaluate((element) => getComputedStyle(element).fill);
const stroke = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluate((element) => getComputedStyle(element).stroke);

async function middleOf(page: Page, selector: string) {
  const found = await page.locator(selector).boundingBox();
  if (found === null) throw new Error(`${selector} is not visible`);
  return { x: found.x + found.width / 2, y: found.y + found.height / 2 };
}

/** Selects a node without pinning it. */
async function select(page: Page, id: number): Promise<void> {
  const at = await middleOf(page, `[data-node="${String(id)}"] .node-circle`);
  await page.keyboard.down("Shift");
  await page.mouse.click(at.x, at.y);
  await page.keyboard.up("Shift");
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
  await expect(page.locator(".node")).toHaveCount(6);
  await expect(page.getByRole("contentinfo")).toContainText(
    en.autosave.status.saved,
  );
});

test("double-click a node to give it a label, which undo takes back", async ({
  page,
}) => {
  await expect(bar(page)).toHaveCount(0);
  const node = await middleOf(page, '[data-node="1"] .node-circle');
  await page.mouse.dblclick(node.x, node.y);
  await expect(labelField(page)).toBeFocused();
  await expect(labelField(page)).toHaveAttribute("placeholder", "2");
  await page.keyboard.type("src");
  await page.keyboard.press("Enter");
  await expect(labels(page)).toHaveText(["1", "src", "3", "4", "5", "6"]);

  // A custom label stays when the numbering changes; the others follow it (3.2).
  await button(page, en.input.base0).click();
  await expect(labels(page)).toHaveText(["0", "src", "2", "3", "4", "5"]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(labels(page)).toHaveText(["1", "src", "3", "4", "5", "6"]);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(labels(page)).toHaveText(["1", "2", "3", "4", "5", "6"]);
  await expect(labelField(page)).toHaveValue("");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(labels(page)).toHaveText(["1", "src", "3", "4", "5", "6"]);
  await expect(labelField(page)).toHaveValue("src");

  // An empty field gives the number back.
  await labelField(page).fill("");
  await labelField(page).blur();
  await expect(labels(page)).toHaveText(["1", "2", "3", "4", "5", "6"]);
});

test("Escape drops what was typed and keeps the selection", async ({
  page,
}) => {
  await select(page, 2);
  await labelField(page).fill("abc");
  await labelField(page).press("Escape");
  await expect(labelField(page)).not.toBeFocused();
  await expect(labelField(page)).toHaveValue("");
  await expect(labels(page)).toHaveText(["1", "2", "3", "4", "5", "6"]);
  await expect(page.locator(".node.selected")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Undo/ })).toBeDisabled();
});

test("a long label is drawn smaller and at most 8 characters long", async ({
  page,
}) => {
  await select(page, 0);
  await labelField(page).fill("Hanoi");
  await labelField(page).press("Enter");
  await labelField(page).fill("Ho Chi Minh City");
  await labelField(page).press("Enter");
  await expect(labels(page).first()).toHaveText("Ho Chi M");
  const size = await labels(page)
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(size).toBe(10);
  const other = await labels(page)
    .nth(1)
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(other).toBe(15);
});

test("colors nodes and edges with a marker on the chosen swatch", async ({
  page,
}) => {
  await select(page, 0);
  await swatch(page, "purple").click();
  await expect(swatch(page, "purple")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, en.style.default)).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  // #9A4FE0 fills the circle; the border is the same as that of any other node (D60).
  expect(await fill(page, 0)).toBe("rgb(154, 79, 224)");
  expect(await fill(page, 1)).toBe("rgb(255, 255, 255)");
  for (const id of [0, 1]) {
    expect(await stroke(page, `[data-node="${String(id)}"] .node-circle`)).toBe(
      "rgb(22, 26, 33)",
    );
  }

  const edge = await middleOf(page, '.edge-weight[data-edge="0"]');
  await page.mouse.click(edge.x, edge.y);
  await expect(bar(page)).toHaveAttribute("aria-label", "Style of edge 1–2");
  await expect(labelField(page)).toHaveCount(0);
  await swatch(page, "teal").click();
  expect(await stroke(page, '.edge[data-edge="0"] .edge-line')).toBe(
    "rgb(12, 148, 136)",
  );
  await button(page, en.style.default).click();
  expect(await stroke(page, '.edge[data-edge="0"] .edge-line')).toBe(
    "rgb(163, 169, 180)",
  );
});

test("the color picker saves once, when it closes", async ({ page }) => {
  await select(page, 3);
  const picker = bar(page).getByLabel(en.style.other);
  // What the browser does: input while the color moves, change once it is chosen.
  await picker.evaluate((input) => {
    if (!(input instanceof HTMLInputElement)) throw new Error("no input");
    for (const value of ["#101010", "#123400", "#123456"]) {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(await fill(page, 3)).toBe("rgb(18, 52, 86)");
  await expect(bar(page).getByLabel("Other color, now #123456")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  expect(await fill(page, 3)).toBe("rgb(255, 255, 255)");
  await expect(page.getByRole("button", { name: /^Undo/ })).toBeDisabled();
});

test("styles change during a run without stopping it, and the bar leaves for presenting", async ({
  page,
}) => {
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await select(page, 4);
  await swatch(page, "gold").click();
  await labelField(page).fill("t");
  await labelField(page).press("Enter");
  await expect(page.locator(".stale-banner")).toHaveCount(0);
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await expect(labels(page).nth(4)).toHaveText("t");
  await expect.poll(() => fill(page, 4)).toBe("rgb(168, 127, 0)");
  // A finished node looks the same whatever its color.
  await button(page, en.player.last).click();
  await expect.poll(() => fill(page, 4)).toBe("rgb(43, 89, 224)");

  await button(page, en.header.present).click();
  await expect(bar(page)).toBeHidden();
  await button(page, en.header.exitPresentation).click();
  await expect(bar(page)).toBeVisible();
});
