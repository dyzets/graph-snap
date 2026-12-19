import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./support/app.ts";

const barHeight = (page: Page) =>
  page.locator(".player-bar").evaluate((bar) => bar.clientHeight);

/** The URL the page loaded a bundled font from. */
const fontUrl = (page: Page, file: string) =>
  page.evaluate(
    (name) =>
      performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .find((url) => url.includes(name)) ?? "",
    file,
  );

// Before the bundled fonts arrive the page uses the system's fallback font, which on
// Linux and Windows is wider. If the bar wrapped in it and unwrapped once the fonts
// came, the canvas changed height and the graph jumped right after load.
test("the player bar keeps one row in a wider fallback font", async ({
  page,
}) => {
  await openApp(page);
  const oneRow = await barHeight(page);

  const sans = await fontUrl(page, "inter-variable");
  const mono = await fontUrl(page, "jetbrains-mono-regular");
  expect(sans).not.toBe("");
  expect(mono).not.toBe("");
  // The same fonts, 15% wider, standing in for a fallback font.
  await page.addStyleTag({
    content: `
      @font-face { font-family: "Wide sans"; src: url("${sans}"); size-adjust: 115%; }
      @font-face { font-family: "Wide mono"; src: url("${mono}"); size-adjust: 115%; }
      .player-bar { --sans: "Wide sans"; --mono: "Wide mono"; font-family: var(--sans); }
    `,
  });
  await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('13px "Wide sans"'),
      document.fonts.load('13px "Wide mono"'),
    ]);
  });

  await expect.poll(() => barHeight(page)).toBe(oneRow);
});
