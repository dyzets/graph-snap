import { expect, type Page, test } from "@playwright/test";
import en from "../../src/i18n/en.json" with { type: "json" };
import { box, paste } from "./support/text-box.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: en.export.heading });
const about = (page: Page) => dialog(page).locator(".export-about");

async function openExport(page: Page, format: string): Promise<void> {
  await button(page, en.header.export).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole("radio", { name: format, exact: true }).check();
}

/** Clicks Download and gives the name of the file and the blob URL it came from. */
async function download(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    dialog(page).getByRole("button", { name: en.export.download }).click(),
  ]);
  await expect(dialog(page)).toBeHidden();
  return { name: file.suggestedFilename(), url: file.url() };
}

const textOf = (page: Page, url: string) =>
  page.evaluate(async (from) => (await fetch(from)).text(), url);

/**
 * The size of a PNG, how many of its pixels differ from the corner, and whether the corner
 * is see-through.
 */
const pngOf = (page: Page, url: string) =>
  page.evaluate(async (from) => {
    const blob = await (await fetch(from)).blob();
    const header = new DataView(await blob.slice(0, 24).arrayBuffer());
    const signature = String.fromCharCode(
      header.getUint8(1),
      header.getUint8(2),
      header.getUint8(3),
    );
    const image = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let ink = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 4; c++) {
        if (Math.abs((pixels[i + c] ?? 0) - (pixels[c] ?? 0)) > 32) {
          ink++;
          break;
        }
      }
    }
    return {
      signature,
      width: header.getUint32(16),
      height: header.getUint32(20),
      ink,
      cornerAlpha: pixels[3],
    };
  }, url);

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(box(page)).toBeVisible();
  await paste(page, "3 2\n1 2 5\n2 3 7");
  await expect(page.locator(".node")).toHaveCount(3);
  // Saved only once the layout has stopped, so the picture keeps its size.
  await expect(page.getByRole("contentinfo")).toContainText(
    en.autosave.status.saved,
  );
});

test("exports a PNG at the scale chosen, with or without background", async ({
  page,
}) => {
  await openExport(page, en.export.formats.png);
  const sizeAt = async (scale: string) => {
    await dialog(page).getByRole("radio", { name: scale }).check();
    const [, width, height] =
      /(\d+) × (\d+) px/.exec((await about(page).textContent()) ?? "") ?? [];
    return { width: Number(width), height: Number(height) };
  };
  const one = await sizeAt("1×");
  expect(one.width).toBeGreaterThan(100);
  const three = await sizeAt("3×");
  expect(three).toEqual({ width: one.width * 3, height: one.height * 3 });

  const opaque = await download(page);
  expect(opaque.name).toBe("graph.png");
  const drawn = await pngOf(page, opaque.url);
  expect(drawn).toMatchObject({ signature: "PNG", ...three, cornerAlpha: 255 });
  // Circles, lines and labels, not an empty image.
  expect(drawn.ink).toBeGreaterThan(1_000);

  await openExport(page, en.export.formats.png);
  await dialog(page).getByLabel(en.export.transparent).check();
  const clear = await download(page);
  expect((await pngOf(page, clear.url)).cornerAlpha).toBe(0);
});

test("exports an SVG with its fonts and colors inside and no marks of editing", async ({
  page,
}) => {
  // Selects and pins node 1, whose band and dot belong to editing.
  await page.locator(".node").first().click();
  await expect(page.locator(".node-pin")).toHaveCount(1);
  await expect(page.locator(".node-selection")).toHaveCount(1);

  await openExport(page, en.export.formats.svg);
  const { name, url } = await download(page);
  expect(name).toBe("graph.svg");
  const svg = await textOf(page, url);
  expect(svg).toMatch(/^<svg [^>]*viewBox="/);
  expect(svg).toContain('font-family: "Inter"');
  expect(svg).toContain('font-family: "JetBrains Mono"; font-weight: 500');
  expect(svg).toContain("data:font/woff2;base64,");
  // Nothing that needs the page: no classes, no variables of the theme.
  expect(svg).not.toContain("class=");
  expect(svg).not.toContain("var(--");
  // A circle for each node and nothing else: no selection band, no pin dot.
  expect(svg.match(/<circle/g)).toHaveLength(3);
  expect(svg.match(/<text/g)).toHaveLength(5);

  // The file opens on its own as the same picture.
  const page2 = await page.context().newPage();
  await page2.setContent(svg);
  await expect(page2.locator("svg text")).toHaveText(["5", "7", "1", "2", "3"]);
  await page2.close();
});

test("a picture shows the marks of the run at the current step", async ({
  page,
}) => {
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".node-halo")).toHaveCount(1);

  await openExport(page, en.export.formats.svg);
  await expect(about(page)).toContainText(en.export.withRun);
  const svg = await textOf(page, (await download(page)).url);
  // The dashed halo around the node being examined (spec 3.3).
  expect(svg).toMatch(/<circle r="[\d.]+" style="[^"]*stroke-dasharray/);
});

test("exports JSON that holds the whole graph", async ({ page }) => {
  await openExport(page, en.export.formats.json);
  await expect(about(page)).toHaveText(en.export.about.json);
  const { name, url } = await download(page);
  expect(name).toBe("graph.json");
  const json: unknown = JSON.parse(await textOf(page, url));
  expect(json).toMatchObject({
    v: 1,
    directed: false,
    weighted: true,
    indexBase: 1,
    n: 3,
    edges: [
      [0, 1, 5],
      [1, 2, 7],
    ],
  });
});

test("an empty graph has no picture, but its JSON can be saved", async ({
  page,
}) => {
  await paste(page, "");
  await expect(page.locator(".node")).toHaveCount(0);
  await openExport(page, en.export.formats.png);
  await expect(about(page)).toHaveText(en.export.empty);
  const save = dialog(page).getByRole("button", { name: en.export.download });
  await expect(save).toBeDisabled();
  await dialog(page)
    .getByRole("radio", { name: en.export.formats.json, exact: true })
    .check();
  await expect(save).toBeEnabled();
  await dialog(page).getByRole("button", { name: en.export.cancel }).click();
  await expect(dialog(page)).toBeHidden();
});

test("keys do not change the page behind the dialog", async ({ page }) => {
  await page.locator(".node").first().click();
  await expect(page.locator(".node-selection")).toHaveCount(1);
  await button(page, en.player.run).click();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");

  await button(page, en.header.export).click();
  await expect(dialog(page)).toBeVisible();
  // On a button, not on a radio, which takes the arrow keys itself.
  const cancel = dialog(page).getByRole("button", { name: en.export.cancel });
  await cancel.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Delete");
  await cancel.click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator(".player-position")).toContainText("Step 1 /");
  await expect(page.locator(".node")).toHaveCount(3);
});
