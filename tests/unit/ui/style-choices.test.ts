import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE } from "../../../src/share/appearance.ts";
import {
  labelChange,
  labelColorOn,
  labelFontSize,
  SWATCHES,
} from "../../../src/ui/canvas/style-choices.ts";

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

  it("keeps at most 8 characters, counting as a reader does", () => {
    expect(labelChange(oneBased, { id: 0 }, "abcdefghij")).toBe("abcdefgh");
    const flags = "🇻🇳🇫🇷🇯🇵🇩🇪🇮🇹🇪🇸🇬🇧🇺🇸🇨🇦";
    expect(labelChange(oneBased, { id: 0 }, flags)).toBe("🇻🇳🇫🇷🇯🇵🇩🇪🇮🇹🇪🇸🇬🇧🇺🇸");
  });
});

describe("labelFontSize", () => {
  it("keeps short labels at full size", () => {
    for (const label of ["1", "42", "999", "src"]) {
      expect(labelFontSize(label)).toBe(FULL_LABEL_SIZE);
    }
  });

  it("draws longer labels smaller, down to 10 px", () => {
    const sizes = ["abcd", "abcde", "abcdef", "abcdefgh", "a".repeat(30)].map(
      (label) => labelFontSize(label),
    );
    expect(sizes[0]).toBeLessThan(FULL_LABEL_SIZE);
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1] ?? 0);
    }
    expect(sizes.at(-1)).toBe(10);
  });

  it("follows the chosen label and node sizes", () => {
    const look = { ...DEFAULT_APPEARANCE, labelSize: 22 };
    expect(labelFontSize("1", look)).toBe(22);
    expect(labelFontSize("999", look)).toBeLessThan(22);
    expect(labelFontSize("999", { ...look, nodeSize: 64 })).toBe(22);
  });
});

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

describe("SWATCHES", () => {
  it("stand out at least 3:1 on the panel of both themes (D51)", () => {
    for (const { color } of SWATCHES) {
      expect(contrast(color, "#FFFFFF")).toBeGreaterThanOrEqual(3);
      expect(contrast(color, "#161920")).toBeGreaterThanOrEqual(3);
    }
  });

  it("are colors that links accept, and all different", () => {
    for (const { color } of SWATCHES) expect(color).toMatch(/^#[0-9A-F]{6}$/);
    expect(new Set(SWATCHES.map((s) => s.color)).size).toBe(8);
  });
});

describe("labelColorOn", () => {
  it("can be read on every swatch and on any other color", () => {
    const channel = ["00", "33", "66", "77", "99", "CC", "FF"];
    const any = channel.flatMap((r) =>
      channel.flatMap((g) => channel.map((b) => `#${r}${g}${b}`)),
    );
    for (const fill of [...SWATCHES.map(({ color }) => color), ...any]) {
      expect(contrast(fill, labelColorOn(fill))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
