import type { Page } from "@playwright/test";
import en from "../../../src/i18n/en.json" with { type: "json" };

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

/**
 * Waits until no node has moved for a few frames. After a change to the graph, such as an
 * undo, the force layout moves the nodes for a moment: a spot measured then may be missed
 * by a click that comes later on a slow machine.
 */
export async function untilStill(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    const places = () =>
      [...document.querySelectorAll(".graph-canvas .node")]
        .map((node) => node.getAttribute("transform"))
        .join(" ");
    let last = places();
    for (let still = 0; still < 3;) {
      await frame();
      const now = places();
      still = now === last ? still + 1 : 0;
      last = now;
    }
  });
}

/** The tab with the palette and the tools (D67). */
export const openDrawTab = (page: Page): Promise<void> =>
  page.getByRole("tab", { name: en.drawing.heading }).click();
