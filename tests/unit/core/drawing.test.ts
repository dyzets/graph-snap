import { describe, expect, it } from "vitest";
import { simplify, touches } from "../../../src/core/drawing.ts";

const line = (...points: readonly (readonly [number, number])[]) => ({
  color: null,
  points: points.map(([x, y]) => ({ x, y })),
});

describe("simplify", () => {
  it("drops points on the line and keeps corners and both ends", () => {
    const { points } = line([0, 0], [5, 0.1], [10, 0], [10, 5], [10, 10]);
    expect(simplify(points, 0.5)).toEqual(
      line([0, 0], [10, 0], [10, 10]).points,
    );
  });

  it("keeps a closed loop, a dot, and a very long line", () => {
    const loop = line([0, 0], [10, 0], [10, 10], [0, 0]).points;
    expect(simplify(loop, 0.5)).toEqual(loop);
    const dot = line([3, 3]).points;
    expect(simplify(dot, 0.5)).toEqual(dot);
    const zigzag = Array.from({ length: 2_000 }, (_, x) => ({ x, y: x % 2 }));
    expect(simplify(zigzag, 0.1)).toHaveLength(2_000);
  });
});

describe("touches", () => {
  const stroke = line([0, 0], [100, 0]);
  const at = (x: number, y: number) => ({ x, y });

  it("finds a stroke near the eraser, between its points too", () => {
    expect(touches(stroke, at(50, 6), at(50, 6), 5)).toBe(true);
    expect(touches(stroke, at(50, 9), at(50, 9), 5)).toBe(false);
    expect(touches(line([3, 3]), at(0, 0), at(0, 0), 5)).toBe(true);
  });

  it("finds a stroke that a fast eraser jumped over", () => {
    expect(touches(stroke, at(50, -80), at(50, 80), 5)).toBe(true);
    expect(touches(stroke, at(150, -80), at(150, 80), 5)).toBe(false);
  });
});
