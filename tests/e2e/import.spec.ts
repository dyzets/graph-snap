import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import bridges from "../fixtures/cp-inputs/bridges.json" with { type: "json" };
import { box, readText } from "./support/text-box.ts";
import { openApp } from "./support/app.ts";

const BRIDGES_NODES = bridges.expected.nodes;

const nodes = (page: Page) => page.locator(".graph-canvas .node");
const menuButton = (page: Page) =>
  page.getByRole("button", { name: en.header.importFrom });
const dialog = (page: Page) => page.locator(".import-dialog");
const pasteBox = (page: Page) =>
  dialog(page).getByRole("textbox", { name: en.import.paste });
const draftBar = (page: Page) => page.locator(".draft-bar");
const panel = (page: Page) =>
  page.getByRole("complementary", { name: en.import.draft.heading });

async function chooseCpText(page: Page): Promise<void> {
  await menuButton(page).click();
  await page.getByRole("menuitem", { name: en.importers.textCp.name }).click();
  await expect(pasteBox(page)).toBeFocused();
}

async function importText(page: Page, text: string): Promise<void> {
  await chooseCpText(page);
  await pasteBox(page).fill(text);
  await dialog(page).getByRole("button", { name: en.import.submit }).click();
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(box(page)).toBeVisible();
  await expect(nodes(page)).toHaveCount(6);
});

test("the menu lists the importers of the registry and works by keyboard", async ({
  page,
}) => {
  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  const item = page.getByRole("menuitem", { name: en.importers.textCp.name });
  await expect(item).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(item).toHaveCount(0);
  await expect(menuButton(page)).toBeFocused();
});

test("an import opens as a draft, and Use this graph is one undo step", async ({
  page,
}) => {
  const before = await readText(page);
  await importText(page, "3 2\n1 2\nx y\n2 3");

  await expect(draftBar(page)).toBeVisible();
  await expect(nodes(page)).toHaveCount(3);
  // The line that could not be read is shown with its warning.
  await expect(panel(page).locator(".import-warning")).toContainText([
    "Line 3",
  ]);
  await expect(panel(page).locator(".import-line")).toHaveText(["x y"]);
  // The open graph and its text wait untouched.
  expect(await readText(page)).toBe(before);
  await expect(page.locator(".input-panel")).toHaveAttribute("inert", "");

  await draftBar(page)
    .getByRole("button", { name: en.import.draft.use })
    .click();
  await expect(draftBar(page)).toHaveCount(0);
  await expect(nodes(page)).toHaveCount(3);
  await expect.poll(() => readText(page)).toBe("3 2\n1 2\n2 3");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(nodes(page)).toHaveCount(6);
  await expect.poll(() => readText(page)).toBe(before);
});

test("the draft is edited with its own undo, and Discard changes nothing", async ({
  page,
}) => {
  const before = await readText(page);
  await importText(page, "1 2\n2 3");
  await expect(nodes(page)).toHaveCount(3);

  // Shift-click selects without pinning. At the measured spot: the layout is still moving.
  const node = await page.locator('[data-node="0"] .node-circle').boundingBox();
  if (node === null) throw new Error("node 0 is not drawn");
  await page.keyboard.down("Shift");
  await page.mouse.click(node.x + node.width / 2, node.y + node.height / 2);
  await page.keyboard.up("Shift");
  await page.keyboard.press("Delete");
  await expect(nodes(page)).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(nodes(page)).toHaveCount(3);

  await draftBar(page)
    .getByRole("button", { name: en.import.draft.discard })
    .click();
  await expect(nodes(page)).toHaveCount(6);
  expect(await readText(page)).toBe(before);
  // Nothing of the draft entered the open graph's history.
  await expect(page.getByRole("button", { name: /^Undo/ })).toBeDisabled();
});

test("input that gives no graph keeps the dialog open with the reason", async ({
  page,
}) => {
  await importText(page, "x y\n1.5 2");
  await expect(dialog(page).getByRole("alert")).toHaveText(
    en.import.atLine
      .replace("{{line}}", "1")
      .replace("{{message}}", en.importers.error.noValidLine),
  );
  await page.keyboard.press("Escape");
  await expect(dialog(page)).not.toBeVisible();
  await expect(nodes(page)).toHaveCount(6);
});

test("a file can be imported instead of pasted text", async ({ page }) => {
  await chooseCpText(page);
  // A real sample input; its .json gives the expected size.
  await dialog(page)
    .getByLabel(en.import.file)
    .setInputFiles("tests/fixtures/cp-inputs/bridges.txt");
  await dialog(page).getByRole("button", { name: en.import.submit }).click();
  await expect(draftBar(page)).toBeVisible();
  await expect(nodes(page)).toHaveCount(BRIDGES_NODES);
});
