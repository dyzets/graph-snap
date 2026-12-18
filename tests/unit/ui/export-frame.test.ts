import { describe, expect, it } from "vitest";
import type { EditorState } from "../../../src/core/graph.ts";
import { decodeGraphJSON } from "../../../src/core/graph-json.ts";
import {
  exportFileName,
  graphFileText,
  MAX_PNG_AREA,
  MAX_PNG_SIDE,
  pictureFrame,
  pngSize,
} from "../../../src/ui/export/export-frame.ts";
import { buildGraph } from "../../support/build-graph.ts";

describe("pictureFrame", () => {
  it("puts a margin of 24 around the drawing", () => {
    expect(pictureFrame({ x: 10, y: -20, width: 100, height: 50 })).toEqual({
      x: -14,
      y: -44,
      width: 148,
      height: 98,
    });
  });

  it("rounds outwards to whole units, so the drawing is never cut", () => {
    const frame = pictureFrame({ x: 0.4, y: -0.4, width: 10.2, height: 9.1 });
    expect(frame).toEqual({ x: -24, y: -25, width: 59, height: 58 });
    expect(frame.x + frame.width).toBeGreaterThanOrEqual(0.4 + 10.2 + 24);
    expect(frame.y + frame.height).toBeGreaterThanOrEqual(-0.4 + 9.1 + 24);
  });
});

describe("pngSize", () => {
  it("gives the scale asked for when it fits", () => {
    expect(pngSize({ width: 600, height: 400 }, 3)).toEqual({
      scale: 3,
      width: 1800,
      height: 1200,
      reduced: false,
    });
  });

  it("keeps a long drawing within the side limit", () => {
    const size = pngSize({ width: 8_000, height: 100 }, 3);
    expect(size.reduced).toBe(true);
    expect(size.width).toBeLessThanOrEqual(MAX_PNG_SIDE);
    expect(size.scale).toBeCloseTo(MAX_PNG_SIDE / 8_000, 9);
  });

  it("keeps a large drawing within the area limit", () => {
    const size = pngSize({ width: 3_000, height: 3_000 }, 2);
    expect(size.reduced).toBe(true);
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_PNG_AREA);
    expect(size.width).toBe(4_096);
  });

  it("makes even a 1× picture smaller when it is too large", () => {
    const size = pngSize({ width: 20_000, height: 20_000 }, 1);
    expect(size.reduced).toBe(true);
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_PNG_AREA);
  });
});

describe("files", () => {
  it("names each format", () => {
    expect(exportFileName("png")).toBe("graph.png");
    expect(exportFileName("svg")).toBe("graph.svg");
    expect(exportFileName("json")).toBe("graph.json");
  });

  it("writes JSON that reads back as the same graph with exact positions", () => {
    const state: EditorState = {
      graph: buildGraph({
        n: 3,
        edges: [
          [0, 1, 2.5],
          [1, 2, 4],
        ],
        weighted: true,
      }),
      layout: new Map([
        [0, { x: 1.234_567, y: -2, pinned: true }],
        [1, { x: 50, y: 60.5, pinned: false }],
        [2, { x: -0.001, y: 7, pinned: false }],
      ]),
    };
    const read = decodeGraphJSON(JSON.parse(graphFileText(state)));
    expect(read).toEqual({ ok: true, state });
  });
});
