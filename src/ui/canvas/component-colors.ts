import type { CSSProperties } from "react";

/** A color in each theme, as `#rrggbb`. */
export interface ThemeColor {
  readonly light: string;
  readonly dark: string;
}

/**
 * The first ten components, each from a different color family so that none can be taken
 * for another. Light colors keep white text at 4.5:1, dark ones the dark text of `--onBlue`,
 * and every one stays readable as text on `--panel`.
 */
export const FIXED_COMPONENT_COLORS: readonly ThemeColor[] = [
  { light: "#2b59e0", dark: "#7c9dff" }, // blue, as a finished node of other algorithms
  { light: "#c2187a", dark: "#f472d0" }, // magenta
  { light: "#15803d", dark: "#4ade80" }, // green
  { light: "#7e22ce", dark: "#c084fc" }, // purple
  { light: "#0e7490", dark: "#22d3ee" }, // cyan
  { light: "#713f12", dark: "#d6b98c" }, // brown
  { light: "#c81e1e", dark: "#ff7b7b" }, // red
  { light: "#616161", dark: "#a3a3a3" }, // gray
  { light: "#716200", dark: "#fde047" }, // olive, yellow in the dark
  { light: "#1f2937", dark: "#f1f5f9" }, // charcoal, near white in the dark
];

/** `--orange`, the node being examined: no component may look like it. */
const ORANGE: ThemeColor = { light: "#b4500a", dark: "#f39a4c" };
const ON_LIGHT = "#ffffff";
const ON_DARK = "#0d0f13";
const PANEL_DARK = "#161920";

type Lab = readonly [number, number, number];

const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

function linearRgb(hex: string): [number, number, number] {
  const channel = (at: number) =>
    toLinear(parseInt(hex.slice(at, at + 2), 16) / 255);
  return [channel(1), channel(3), channel(5)];
}

function luminance(hex: string): number {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio of WCAG 2. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** OKLab, where distance follows how different two colors look. */
function oklab(hex: string): Lab {
  const [r, g, b] = linearRgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The sRGB color of an OKLCH one, or undefined when sRGB cannot show it. */
function fromOklch(lightness: number, chroma: number, hue: number) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  if (rgb.some((c) => c < -1e-4 || c > 1 + 1e-4)) return undefined;
  return `#${rgb
    .map((c) =>
      Math.round(toGamma(Math.min(1, Math.max(0, c))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** The most saturated color of this lightness and hue that sRGB can show. */
function vivid(lightness: number, hue: number): string | undefined {
  for (let chroma = 0.2; chroma >= 0.06; chroma -= 0.005) {
    const hex = fromOklch(lightness, chroma, hue);
    if (hex !== undefined) return hex;
  }
  return undefined;
}

/** How different two colors look: the closer of the two themes counts. */
function distance(a: readonly [Lab, Lab], b: readonly [Lab, Lab]): number {
  const apart = (x: Lab, y: Lab) =>
    Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  return Math.min(apart(a[0], b[0]), apart(a[1], b[1]));
}

const labs = ({ light, dark }: ThemeColor): [Lab, Lab] => [
  oklab(light),
  oklab(dark),
];

interface Candidate {
  readonly color: ThemeColor;
  readonly lab: readonly [Lab, Lab];
  /** Distance to the nearest color in use, orange included. */
  nearest: number;
}

/**
 * Colors past the fixed ones, chosen one by one as far as possible from every color in use,
 * so the same graph always gets the same colors. Built on first use and then extended.
 */
const generated: ThemeColor[] = [];
let candidates: Candidate[] | undefined;

function makeCandidates(): Candidate[] {
  const orange = labs(ORANGE);
  const taken = [orange, ...FIXED_COMPONENT_COLORS.map(labs)];
  const all: Candidate[] = [];
  for (let hue = 0; hue < 360; hue += 10) {
    for (const [lightLevel, darkLevel] of [
      [0.44, 0.88],
      [0.5, 0.8],
      [0.56, 0.72],
    ] as const) {
      const light = vivid(lightLevel, hue);
      const dark = vivid(darkLevel, hue);
      if (light === undefined || dark === undefined) continue;
      if (contrast(light, ON_LIGHT) < 4.5) continue;
      if (contrast(dark, ON_DARK) < 4.5 || contrast(dark, PANEL_DARK) < 4.5)
        continue;
      const color = { light, dark };
      const lab = labs(color);
      // Not even once all colors are used up may a component look like the current node.
      if (distance(lab, orange) < 0.12) continue;
      all.push({
        color,
        lab,
        nearest: Math.min(...taken.map((other) => distance(lab, other))),
      });
    }
  }
  return all;
}

function nextGenerated(): ThemeColor {
  candidates ??= makeCandidates();
  let best = candidates[0];
  for (const candidate of candidates) {
    if (best === undefined || candidate.nearest > best.nearest)
      best = candidate;
  }
  if (best === undefined) throw new Error("no component color to generate");
  for (const candidate of candidates) {
    candidate.nearest = Math.min(
      candidate.nearest,
      distance(candidate.lab, best.lab),
    );
  }
  return best.color;
}

/**
 * The color of the component with this index. Past the fixed ten, a color goes as far as it
 * can from all before it; with many components some must still come close.
 */
export function componentColor(index: number): ThemeColor {
  const fixed = FIXED_COMPONENT_COLORS[index];
  if (fixed !== undefined) return fixed;
  while (generated.length <= index - FIXED_COMPONENT_COLORS.length) {
    generated.push(nextGenerated());
  }
  const color = generated[index - FIXED_COMPONENT_COLORS.length];
  if (color === undefined) throw new Error("component color out of range");
  return color;
}

/** Sets the color of a component for an element with the class `component`. */
export function componentStyle(index: number): CSSProperties {
  const { light, dark } = componentColor(index);
  const style: CSSProperties & Record<`--${string}`, string> = {
    "--component-light": light,
    "--component-dark": dark,
  };
  return style;
}
