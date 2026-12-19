import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box } from "./support/text-box.ts";
import { openApp, openDrawTab } from "./support/app.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const bar = (page: Page) => page.locator(".style-bar");
const labelField = (page: Page) =>
  bar(page).getByRole("textbox", { name: en.style.label });
const color = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true });
const labels = (page: Page) => page.locator(".graph-canvas .node-label");
const node = (page: Page, id: number) =>
  page.locator(`[data-node="${String(id)}"]`);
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
  const at = await middleOf(page, '[data-node="1"] .node-circle');
  await page.mouse.dblclick(at.x, at.y);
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

test("a long label makes its node wider, up to 16 characters", async ({
  page,
}) => {
  await select(page, 0);
  await labelField(page).fill("Ho Chi Minh City Center");
  await labelField(page).press("Enter");
  await expect(labels(page).first()).toHaveText("Ho Chi Minh City");
  const [wide, text, other] = await Promise.all([
    circle(page, 0).boundingBox(),
    labels(page).first().boundingBox(),
    circle(page, 1).boundingBox(),
  ]);
  if (wide === null || text === null || other === null) throw new Error("gone");
  expect(wide.height).toBeCloseTo(other.height, 0);
  expect(wide.width).toBeGreaterThan(text.width);
});

test("the palette colors nodes and edges by clicking them", async ({
  page,
}) => {
  await openDrawTab(page);
  await color(page, "Dark indigo").check();
  await expect(button(page, en.drawing.fill)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await node(page, 0).click();
  // #3B00A9 fills the circle; the border is the same as that of any other node (D60).
  expect(await fill(page, 0)).toBe("rgb(59, 0, 169)");
  expect(await fill(page, 1)).toBe("rgb(255, 255, 255)");
  for (const id of [0, 1]) {
    expect(await stroke(page, `[data-node="${String(id)}"] .node-circle`)).toBe(
      "rgb(22, 26, 33)",
    );
  }
  // The click colors and does nothing else.
  await expect(page.locator(".node-pin")).toHaveCount(0);
  await expect(page.locator(".selected")).toHaveCount(0);

  const edge = page.locator('.edge-weight[data-edge="0"]');
  await edge.click();
  expect(await stroke(page, '.edge[data-edge="0"] .edge-line')).toBe(
    "rgb(59, 0, 169)",
  );
  await color(page, en.drawing.default).check();
  await edge.click();
  await node(page, 0).click();
  expect(await stroke(page, '.edge[data-edge="0"] .edge-line')).toBe(
    "rgb(163, 169, 180)",
  );
  expect(await fill(page, 0)).toBe("rgb(255, 255, 255)");

  // Escape puts the tool away: a click pins again.
  await page.keyboard.press("Escape");
  await node(page, 0).click();
  await expect(page.locator(".node-pin")).toHaveCount(1);
});

test("any other color is taken when the picker closes", async ({ page }) => {
  await openDrawTab(page);
  const picker = page.getByLabel(en.drawing.other);
  // What the browser does: input while the color moves, change once it is chosen.
  await picker.evaluate((input) => {
    if (!(input instanceof HTMLInputElement)) throw new Error("no input");
    for (const value of ["#101010", "#123400", "#123456"]) {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.getByLabel("Other color, now #123456")).toBeVisible();
  await node(page, 3).click();
  expect(await fill(page, 3)).toBe("rgb(18, 52, 86)");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await fill(page, 3)).toBe("rgb(255, 255, 255)");
  await expect(page.getByRole("button", { name: /^Undo/ })).toBeDisabled();
});

test("styles change during a run without stopping it, and the bar leaves for presenting", async ({
  page,
}) => {
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await openDrawTab(page);
  await color(page, "Dark gold").check();
  await node(page, 4).click();
  await page.keyboard.press("Escape");
  await select(page, 4);
  await labelField(page).fill("t");
  await labelField(page).press("Enter");
  await expect(page.locator(".stale-banner")).toHaveCount(0);
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await expect(labels(page).nth(4)).toHaveText("t");
  await expect.poll(() => fill(page, 4)).toBe("rgb(158, 100, 0)");
  // A finished node looks the same whatever its color.
  await button(page, en.player.last).click();
  await expect.poll(() => fill(page, 4)).toBe("rgb(43, 89, 224)");

  await button(page, en.header.present).click();
  await expect(bar(page)).toBeHidden();
  await button(page, en.header.exitPresentation).click();
  await expect(bar(page)).toBeVisible();
});
