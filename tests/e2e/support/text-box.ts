import { expect, type Page } from "@playwright/test";
import en from "../../../src/i18n/en.json" with { type: "json" };

export const box = (page: Page) =>
  page.getByRole("textbox", { name: en.input.label });

/** The whole text, one line per row. */
export const readText = (page: Page) =>
  box(page)
    .locator(".cm-line")
    .evaluateAll((rows) => rows.map((row) => row.textContent).join("\n"));

export const expectText = (page: Page, expected: string) =>
  expect.poll(() => readText(page)).toBe(expected);

/** Replaces the whole text by a real paste. */
export async function paste(page: Page, value: string): Promise<void> {
  await box(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await box(page).evaluate((element, pasted) => {
    const data = new DataTransfer();
    data.setData("text/plain", pasted);
    const init = {
      clipboardData: data,
      // Firefox ignores clipboardData here and builds the event's own from these two,
      // which other browsers ignore in turn; without them it pastes nothing.
      dataType: "text/plain",
      data: pasted,
      bubbles: true,
      cancelable: true,
    };
    element.dispatchEvent(new ClipboardEvent("paste", init));
  }, value);
}

/** What the "Detected" line shows, such as "n m header (auto) · 1-indexed · …". */
export async function readDetected(page: Page): Promise<string> {
  const style = await page
    .getByLabel(en.detected.header)
    .locator("option:checked")
    .textContent();
  const items = await page
    .getByRole("group", { name: en.detected.heading })
    .getByRole("button")
    .allTextContents();
  return [style, ...items].join(" · ");
}
