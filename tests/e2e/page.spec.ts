import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { openApp } from "./support/app.ts";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
const undo = (page: Page) => button(page, /^Undo/);
const redo = (page: Page) => button(page, /^Redo/);
const nodes = (page: Page) => page.locator(".node");
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

const LIGHT = "rgb(243, 244, 246)";
const DARK = "rgb(13, 15, 19)";

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await expect(nodes(page)).toHaveCount(6);
});

test("undo and redo buttons say what they do", async ({ page }) => {
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeDisabled();

  await nodes(page).first().click();
  await page.keyboard.press("Delete");
  await expect(nodes(page)).toHaveCount(5);
  await expect(undo(page)).toHaveAttribute(
    "title",
    new RegExp(en.command.removeNode),
  );
  await undo(page).click();
  await expect(nodes(page)).toHaveCount(6);
  // The click that selected the node also pinned it (D40).
  await undo(page).click();
  await expect(undo(page)).toBeDisabled();
  await redo(page).click();
  await redo(page).click();
  await expect(nodes(page)).toHaveCount(5);
});

test("the theme follows the system, can be switched, and is remembered", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  expect(await background(page)).toBe(LIGHT);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background(page)).toBe(DARK);

  await button(page, en.header.toLight).click();
  expect(await background(page)).toBe(LIGHT);
  await page.reload();
  expect(await background(page)).toBe(LIGHT);

  await button(page, en.header.toDark).click();
  expect(await background(page)).toBe(DARK);
  await page.emulateMedia({ colorScheme: "light" });
  expect(await background(page)).toBe(LIGHT);
});

test("? opens the shortcut sheet, and the page behind it does not react", async ({
  page,
}) => {
  const sheet = page.getByRole("dialog", { name: en.shortcuts.heading });
  await nodes(page).first().click();
  await page.keyboard.press("?");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(nodes(page)).toHaveCount(6);

  await button(page, en.header.shortcuts).click();
  await expect(sheet).toBeVisible();
  await button(page, en.shortcuts.close).click();
  await expect(sheet).toBeHidden();
  // The keys work again.
  await page.keyboard.press("?");
  await expect(sheet).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(sheet).toBeHidden();
});

test("the footer links to a new GitHub issue, telling GitHub nothing", async ({
  page,
}) => {
  const link = page.getByRole("link", { name: en.footer.report });
  await expect(link).toHaveAttribute(
    "href",
    "https://github.com/dyzets/graph-snap/issues/new",
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noreferrer/);
});

test("a question mark typed into the text box stays there", async ({
  page,
}) => {
  await page.getByRole("textbox", { name: en.input.label }).click();
  await page.keyboard.type("?");
  await expect(page.getByRole("dialog")).toBeHidden();
});
