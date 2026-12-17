import { describe, expect, it } from "vitest";
import {
  fitViewport,
  viewportTransform,
} from "../../../src/ui/canvas/viewport.ts";

const SIZE = { width: 800, height: 600 };
const at = (x: number, y: number) => ({ x, y, pinned: false });

describe("fitViewport", () => {
  it("centers a small graph without enlarging it", () => {
    const layout = new Map([
      [0, at(100, 100)],
      [1, at(200, 300)],
    ]);
    expect(fitViewport(layout, SIZE)).toEqual({
      center: { x: 150, y: 200 },
      scale: 1,
    });
  });

  it("shrinks a large graph until every node is inside", () => {
    const layout = new Map([
      [0, at(-4000, 0)],
      [1, at(4000, 1000)],
    ]);
    const { center, scale } = fitViewport(layout, SIZE);
    expect(scale).toBeLessThan(0.1);
    for (const { x, y } of layout.values()) {
      expect(Math.abs(x - center.x) * scale).toBeLessThan(SIZE.width / 2);
      expect(Math.abs(y - center.y) * scale).toBeLessThan(SIZE.height / 2);
    }
  });

  it("has a usable view of an empty graph and of a canvas without size", () => {
    expect(fitViewport(new Map(), SIZE).scale).toBe(1);
    const hidden = fitViewport(new Map([[0, at(0, 0)]]), {
      width: 0,
      height: 0,
    });
    expect(hidden.scale).toBeGreaterThan(0);
  });

  it("puts the center of the view in the middle of the canvas", () => {
    expect(viewportTransform({ center: { x: 5, y: 6 }, scale: 2 }, SIZE)).toBe(
      "translate(400 300) scale(2) translate(-5 -6)",
    );
  });
});
