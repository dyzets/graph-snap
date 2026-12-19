import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp } from "./support/app.ts";
import { box, expectText, paste, readText } from "./support/text-box.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: en.random.heading });
const field = (page: Page, name: string) =>
  dialog(page).getByRole("spinbutton", { name });
const nodes = (page: Page) => page.locator(".graph-canvas .node");
const edges = (page: Page) => page.locator(".graph-canvas .edge");

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
  await expect(nodes(page)).toHaveCount(6);
});

test("Clear empties the canvas and the text, and undo brings them back", async ({
  page,
}) => {
  const before = await readText(page);
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  const clear = button(page, en.input.clearGraph);
  await clear.click();
  await expect(nodes(page)).toHaveCount(0);
  await expect(box(page).locator(".cm-placeholder")).toBeVisible();
  await expect(page.locator(".stale-banner")).toHaveCount(0);
  await expect(clear).toBeDisabled();

  await page.keyboard.press("ControlOrMeta+z");
  await expect(nodes(page)).toHaveCount(6);
  await expectText(page, before);

  // The next text is read without the numbering of the last.
  await clear.click();
  await paste(page, "0 1\n1 2");
  await expect(nodes(page)).toHaveText(["0", "1", "2"]);
});

test("Random makes the graph that was asked for", async ({ page }) => {
  await button(page, en.input.random).click();
  await field(page, en.random.nodes).fill("10");
  await field(page, en.random.components).fill("3");
  await field(page, en.random.edges).fill("9");
  await field(page, en.random.minWeight).fill("-5");
  await field(page, en.random.maxWeight).fill("-3");
  await dialog(page).getByRole("button", { name: en.input.base0 }).click();
  await dialog(page).getByRole("button", { name: en.random.create }).click();

  await expect(dialog(page)).toBeHidden();
  await expect(nodes(page)).toHaveCount(10);
  await expect(edges(page)).toHaveCount(9);
  const [header, ...lines] = (await readText(page)).split("\n");
  expect(header).toBe("10 9");
  expect(lines).toHaveLength(9);
  for (const line of lines) expect(line).toMatch(/^\d \d -[345]$/);
  await expect(nodes(page).first()).toHaveText("0");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(nodes(page)).toHaveCount(6);

  // The choices are still there for another one.
  await button(page, en.input.random).click();
  await expect(field(page, en.random.nodes)).toHaveValue("10");
  await dialog(page).getByRole("switch", { name: en.random.tree }).click();
  await expect(field(page, en.random.edges)).toHaveValue("7");
  await expect(field(page, en.random.edges)).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(nodes(page)).toHaveCount(6);
});

test("Random says which numbers fit and waits for them", async ({ page }) => {
  await button(page, en.input.random).click();
  const create = dialog(page).getByRole("button", { name: en.random.create });
  // Passing through "2" does not lose the 12 edges.
  await field(page, en.random.nodes).fill("2");
  await expect(field(page, en.random.edges)).toHaveValue("1");
  await field(page, en.random.nodes).fill("8");
  await expect(field(page, en.random.edges)).toHaveValue("12");
  await field(page, en.random.edges).fill("99");
  await expect(dialog(page)).toContainText("Must be 7 to 28");
  await expect(create).toBeDisabled();
  await field(page, en.random.edges).fill("28");
  await expect(create).toBeEnabled();
});
