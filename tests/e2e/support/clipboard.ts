import type { BrowserContext, Page } from "@playwright/test";

declare global {
  interface Window {
    lastCopied?: string;
  }
}

/**
 * Lets the page copy, and keeps what it copies where the test can read it. Only Chromium
 * takes clipboard permissions, and reading the clipboard back needs one Firefox does not
 * grant, so the text is caught on its way in while the real copy still happens.
 */
export async function watchCopies(
  page: Page,
  context: BrowserContext,
  browserName: string,
): Promise<void> {
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  await page.addInitScript(() => {
    const { clipboard } = navigator;
    const write = clipboard.writeText.bind(clipboard);
    clipboard.writeText = async (text: string) => {
      await write(text);
      window.lastCopied = text;
    };
  });
}

/** What the page last copied, after a successful copy. */
export const lastCopied = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => window.lastCopied);
