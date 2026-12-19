import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE } from "../../../src/share/appearance.ts";
import {
  fitLabel,
  labelChange,
  labelColorOn,
} from "../../../src/ui/canvas/style-choices.ts";
import { HUES, isInPalette } from "../../../src/ui/drawing/palette.ts";

const FULL_LABEL_SIZE = DEFAULT_APPEARANCE.labelSize;
const oneBased = { indexBase: 1 } as const;

describe("labelChange", () => {
  it("sets a new label, trimmed", () => {
    expect(labelChange(oneBased, { id: 0 }, "  src ")).toBe("src");
  });

  it("changes nothing when the label is the same", () => {
    expect(labelChange(oneBased, { id: 0, label: "s" }, "s")).toBeUndefined();
    expect(labelChange(oneBased, { id: 0 }, "")).toBeUndefined();
  });

  it("resets to the number on an empty field", () => {
    expect(labelChange(oneBased, { id: 0, label: "s" }, "  ")).toBeNull();
  });

  it("takes the node's own number as no label, so it keeps following the numbering", () => {
    expect(labelChange(oneBased, { id: 2, label: "t" }, "3")).toBeNull();
    expect(
      labelChange({ indexBase: 0 }, { id: 2, label: "t" }, "2"),
    ).toBeNull();
    expect(labelChange(oneBased, { id: 2 }, "3")).toBeUndefined();
    // Another node's number is a label like any other.
    expect(labelChange(oneBased, { id: 2 }, "1")).toBe("1");
  });

  it("keeps at most 16 characters, counting as a reader does (D64)", () => {
    expect(labelChange(oneBased, { id: 0 }, "Ho Chi Minh City Center")).toBe(
      "Ho Chi Minh City",
    );
    expect(labelChange(oneBased, { id: 0 }, "🇻🇳".repeat(17))).toBe(
      "🇻🇳".repeat(16),
    );
  });
});

describe("fitLabel", () => {
  it("keeps short labels at full size in a circle", () => {
    for (const label of ["1", "42", "999", "src"]) {
      expect(fitLabel(label)).toEqual({ fontSize: FULL_LABEL_SIZE, extra: 0 });
    }
  });

  it("draws a longer label smaller, then in a wider node at 12 px (D64)", () => {
    expect(fitLabel("abcd")).toEqual({ fontSize: 13.5, extra: 0 });
    const long = ["abcde", "abcdef", "Ho Chi Minh City"].map((l) =>
      fitLabel(l),
    );
    let before = 0;
    for (const { fontSize, extra } of long) {
      expect(fontSize).toBe(12);
      expect(extra).toBeGreaterThan(before);
      before = extra;
    }
    // Twice as wide per character.
    expect(fitLabel("東京都港区").extra).toBeGreaterThan(
      fitLabel("abcde").extra,
    );
  });

  it("follows the chosen label and node sizes", () => {
    const look = { ...DEFAULT_APPEARANCE, labelSize: 22 };
    expect(fitLabel("1", look).fontSize).toBe(22);
    expect(fitLabel("999", look).fontSize).toBeLessThan(22);
    expect(fitLabel("999", { ...look, nodeSize: 64 }).fontSize).toBe(22);
    expect(fitLabel("abcde", { ...look, nodeSize: 64 }).extra).toBe(0);
  });
});

const PALETTE = HUES.flatMap(({ light, dark }) => [light, dark]);

/** Contrast ratio of WCAG 2. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0);
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
}

describe("the palette (D66)", () => {
  it("has 38 different colors that links accept", () => {
    for (const color of PALETTE) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/);
      expect(isInPalette(color)).toBe(true);
    }
    expect(new Set(PALETTE).size).toBe(38);
    expect(isInPalette("#123456")).toBe(false);
  });
});

describe("labelColorOn", () => {
  it("can be read on every color of the palette and on any other color", () => {
    const channel = ["00", "33", "66", "77", "99", "CC", "FF"];
    const any = channel.flatMap((r) =>
      channel.flatMap((g) => channel.map((b) => `#${r}${g}${b}`)),
    );
    for (const fill of [...PALETTE, ...any]) {
      expect(contrast(fill, labelColorOn(fill))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
