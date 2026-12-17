import { describe, expect, it } from "vitest";
import {
  fitViewport,
  gridBackground,
  panBy,
  toGraphPoint,
  viewportTransform,
  zoomAt,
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

describe("zoom and pan", () => {
  const view = { center: { x: 10, y: -20 }, scale: 0.5 };

  it("finds the graph point under a pixel", () => {
    expect(toGraphPoint(view, SIZE, { x: 400, y: 300 })).toEqual(view.center);
    expect(toGraphPoint(view, SIZE, { x: 500, y: 300 })).toEqual({
      x: 210,
      y: -20,
    });
  });

  it("zooms around the pointer", () => {
    const pixel = { x: 120, y: 450 };
    const before = toGraphPoint(view, SIZE, pixel);
    const zoomed = zoomAt(view, SIZE, pixel, 1.7);
    expect(zoomed.scale).toBeCloseTo(0.85);
    const after = toGraphPoint(zoomed, SIZE, pixel);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("stops at the smallest and largest scale without moving", () => {
    const far = zoomAt(view, SIZE, { x: 0, y: 0 }, 1e9);
    expect(far.scale).toBe(4);
    expect(zoomAt(far, SIZE, { x: 0, y: 0 }, 2)).toEqual(far);
    expect(zoomAt(view, SIZE, { x: 0, y: 0 }, 1e-9).scale).toBeGreaterThan(0);
  });

  it("pans by pixels, whatever the scale", () => {
    const pixel = { x: 100, y: 100 };
    const point = toGraphPoint(view, SIZE, pixel);
    const panned = panBy(view, { x: 30, y: -40 });
    expect(toGraphPoint(panned, SIZE, { x: 130, y: 60 })).toEqual(point);
  });

  it("keeps the grid dots apart at any zoom", () => {
    for (const scale of [0.05, 0.3, 1, 2.5, 4]) {
      const step = parseFloat(
        gridBackground({ ...view, scale }, SIZE).backgroundSize,
      );
      expect(step).toBeGreaterThan(15);
      expect(step).toBeLessThan(34);
    }
  });
});
