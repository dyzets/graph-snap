import type { Page } from "@playwright/test";

/**
 * Opens the app and waits until the canvas stops moving, for tests that click at a
 * measured spot. The bundled fonts arrive after the first paint; text reflowed in them
 * can change the canvas height, and the graph re-centers. On CI's wider fallback font
 * the player bar wraps to two rows until Inter loads, which moved the graph about 20 px
 * between measuring a weight and double-clicking it.
 */
export async function openApp(page: Page): Promise<void> {
  await page.goto("./");
  await page.evaluate(async () => {
    // document.fonts.ready alone can resolve before WebKit has started the downloads.
    await Promise.all([...document.fonts].map((face) => face.load()));
    const frame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    const drawing = () => document.querySelector(".graph-drawing");
    const shape = () => {
      const canvas = document.querySelector(".graph-canvas");
      const { width, height } = canvas?.getBoundingClientRect() ?? {};
      return `${String(width)} ${String(height)} ${String(drawing()?.getAttribute("transform"))}`;
    };
    // The canvas is drawn once it has a size, and redraws a frame or two after a resize.
    let last = shape();
    for (let stable = 0; stable < 3;) {
      await frame();
      const now = shape();
      stable = now === last && drawing() ? stable + 1 : 0;
      last = now;
    }
  });
}
