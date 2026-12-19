import { describe, expect, it } from "vitest";
import {
  componentColor,
  FIXED_COMPONENT_COLORS,
} from "../../../src/ui/canvas/component-colors.ts";

const HEX = /^#[0-9a-f]{6}$/;

const linear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) =>
    linear(parseInt(hex.slice(at, at + 2), 16) / 255),
  );
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** CIELAB ΔE 1976: a check independent of the OKLab used to pick the colors. */
function lab(hex: string): number[] {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) =>
    linear(parseInt(hex.slice(at, at + 2), 16) / 255),
  );
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function deltaE(a: string, b: string): number {
  const [x, y] = [lab(a), lab(b)];
  return Math.hypot(...x.map((v, i) => v - (y[i] ?? 0)));
}

const colors = Array.from({ length: 40 }, (_, i) => componentColor(i));

describe("component colors", () => {
  it("starts with the ten fixed colors, blue first", () => {
    expect(FIXED_COMPONENT_COLORS).toHaveLength(10);
    expect(colors.slice(0, 10)).toEqual(FIXED_COMPONENT_COLORS);
    expect(colors[0]).toEqual({ light: "#2b59e0", dark: "#7c9dff" });
  });

  it("never repeats a color among the first forty components", () => {
    for (const theme of ["light", "dark"] as const) {
      expect(new Set(colors.map((c) => c[theme])).size).toBe(colors.length);
    }
  });

  it("keeps the colors of the fixed ten well apart in both themes", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const [i, a] of FIXED_COMPONENT_COLORS.entries()) {
        for (const b of FIXED_COMPONENT_COLORS.slice(i + 1)) {
          expect(deltaE(a[theme], b[theme])).toBeGreaterThan(25);
        }
      }
    }
  });

  it("keeps the node label and the component name readable", () => {
    for (const { light, dark } of colors) {
      expect(contrast(light, "#ffffff")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dark, "#0d0f13")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dark, "#161920")).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives the same colors every time, in any order of asking", () => {
    expect(componentColor(1999)).toEqual(componentColor(1999));
    expect(componentColor(25)).toEqual(colors[25]);
    for (const { light, dark } of [componentColor(1999), ...colors]) {
      expect([light, dark]).toEqual([
        expect.stringMatching(HEX),
        expect.stringMatching(HEX),
      ]);
    }
  });
});
