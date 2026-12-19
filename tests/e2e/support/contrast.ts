import type { Page } from "@playwright/test";

// axe cannot judge text drawn in the SVG canvas (too short, or over other shapes), so this
// pairs each canvas text with the surface it is drawn on and measures the WCAG ratio
// from the colors the browser computed (spec 8.1).

export interface Contrast {
  /** What the text is, such as "node-label 3" or "edge-weight 7". */
  readonly text: string;
  readonly ratio: number;
  readonly fg: string;
  readonly bg: string;
}

/** The contrast of every text in the canvas, once all animations have ended. */
export function canvasContrast(page: Page): Promise<Contrast[]> {
  return page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) => animation.effect?.getTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    );

    // Any CSS color, including color-mix() and light-dark(), as the browser paints it.
    const paint = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    });
    if (paint === null) throw new Error("no 2D canvas");
    const rgba = (color: string): [number, number, number, number] => {
      paint.clearRect(0, 0, 1, 1);
      paint.fillStyle = color;
      paint.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = paint.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    /** The share of an element that shows, through its own and its parents' opacity. */
    const opacityOf = (element: Element | null): number => {
      let shown = 1;
      for (let at = element; at !== null; at = at.parentElement) {
        shown *= Number(getComputedStyle(at).opacity);
      }
      return shown;
    };
    const over = (
      [r, g, b, a]: [number, number, number, number],
      base: [number, number, number],
    ): [number, number, number] => [
      r * a + base[0] * (1 - a),
      g * a + base[1] * (1 - a),
      b * a + base[2] * (1 - a),
    ];
    const luminance = (rgb: [number, number, number]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((c) => {
        const s = c / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const hex = (rgb: [number, number, number]) =>
      `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

    const canvas = document.querySelector(".graph-canvas");
    if (canvas === null) throw new Error("no canvas");
    /** The page behind the canvas, solid. */
    let behind: Element | null = canvas;
    while (
      behind !== null &&
      rgba(getComputedStyle(behind).backgroundColor)[3] === 0
    ) {
      behind = behind.parentElement;
    }
    const pageColor = over(
      rgba(getComputedStyle(behind ?? document.body).backgroundColor),
      [255, 255, 255],
    );

    const results = [];
    for (const text of canvas.querySelectorAll("text")) {
      if (text.textContent === "" || opacityOf(text) === 0) continue;
      const group = text.parentElement;
      // A node's label is drawn on its circle, a weight on its box, the rest on the canvas.
      const surface = text.classList.contains("node-label")
        ? group?.querySelector(".node-circle")
        : group?.classList.contains("edge-weight")
          ? group.querySelector("rect")
          : null;
      let bg = pageColor;
      if (surface !== null && surface !== undefined) {
        const [sr, sg, sb, sa] = rgba(getComputedStyle(surface).fill);
        bg = over([sr, sg, sb, sa * opacityOf(surface)], pageColor);
      }
      const [r, g, b, a] = rgba(getComputedStyle(text).fill);
      const fg = over([r, g, b, a * opacityOf(text)], bg);
      const [light, dark] = [luminance(fg), luminance(bg)].sort(
        (x, y) => y - x,
      );
      const kind =
        text.classList[0] ??
        (group?.classList.contains("edge-weight") ? "edge-weight" : "text");
      results.push({
        text: `${kind} ${text.textContent}`,
        ratio:
          Math.round((((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)) * 100) /
          100,
        fg: hex(fg),
        bg: hex(bg),
      });
    }
    return results;
  });
}
