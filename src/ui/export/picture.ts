import interUrl from "../fonts/inter-variable.woff2?url";
import monoMediumUrl from "../fonts/jetbrains-mono-medium.woff2?url";
import monoRegularUrl from "../fonts/jetbrains-mono-regular.woff2?url";
import monoSemiboldUrl from "../fonts/jetbrains-mono-semibold.woff2?url";
import { type Box, type PngSize, pictureFrame } from "./export-frame.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

/** The marks of editing, which a picture leaves out (D49). */
const EDITING_ONLY =
  ".edge-hit, .edge-weight-hit, .node-selection, .node-pin, .new-edge";

/** The group of the canvas that holds the graph, inside the zoom and pan. */
export const findDrawing = (): SVGGElement | null =>
  document.querySelector<SVGGElement>(".graph-canvas > .graph-drawing");

interface Copy {
  readonly drawing: SVGGElement;
  /** In the coordinates of the graph. */
  readonly box: Box;
  readonly background: string;
}

/**
 * Works on a copy of the drawing in a hidden canvas, so that the rules of the canvas apply
 * to it without the animation of a run, which would show a mark halfway (D44).
 */
function withCopy<T>(drawing: SVGGElement, use: (copy: Copy) => T): T {
  const host = document.createElementNS(SVG_NS, "svg");
  host.setAttribute("class", "graph-canvas");
  host.setAttribute("aria-hidden", "true");
  host.setAttribute(
    "style",
    "position: fixed; left: 0; top: 0; width: 1px; height: 1px; visibility: hidden; pointer-events: none",
  );
  const copy = drawing.cloneNode(true);
  if (!(copy instanceof SVGGElement)) throw new Error("not a drawing");
  copy.removeAttribute("transform");
  for (const element of copy.querySelectorAll(EDITING_ONLY)) element.remove();
  host.append(copy);
  document.body.append(host);
  try {
    const { x, y, width, height } = copy.getBBox();
    return use({
      drawing: copy,
      box: { x, y, width, height },
      background: getComputedStyle(host).backgroundColor,
    });
  } finally {
    host.remove();
  }
}

/** The frame of a picture of the drawing; undefined when there is nothing to draw. */
export function measurePicture(drawing: SVGGElement): Box | undefined {
  return withCopy(drawing, ({ box }) =>
    box.width === 0 && box.height === 0 ? undefined : pictureFrame(box),
  );
}

export interface PictureOptions {
  readonly background: boolean;
  /** The size the picture is drawn at, when not one pixel per unit. */
  readonly size?: PngSize;
}

export interface Picture {
  readonly svg: string;
  readonly frame: Box;
}

/** A standalone SVG of the drawing, with its colors and fonts inside (D49). */
export async function drawPicture(
  drawing: SVGGElement,
  options: PictureOptions,
): Promise<Picture> {
  const { copy, frame, background, faces } = withCopy(drawing, (found) => {
    const used = inlineStyles(found.drawing);
    return {
      copy: found.drawing,
      frame: pictureFrame(found.box),
      background: found.background,
      faces: FACES.filter((face) => used.has(faceKey(face))),
    };
  });
  const root = document.createElementNS(SVG_NS, "svg");
  root.setAttribute("xmlns", SVG_NS);
  root.setAttribute("width", String(options.size?.width ?? frame.width));
  root.setAttribute("height", String(options.size?.height ?? frame.height));
  root.setAttribute(
    "viewBox",
    [frame.x, frame.y, frame.width, frame.height].join(" "),
  );
  if (faces.length > 0) {
    const style = document.createElementNS(SVG_NS, "style");
    style.textContent = (await Promise.all(faces.map(fontFaceRule))).join("\n");
    root.append(style);
  }
  if (options.background) {
    const rect = document.createElementNS(SVG_NS, "rect");
    for (const [name, value] of Object.entries(frame)) {
      rect.setAttribute(name, String(value));
    }
    rect.setAttribute("fill", background);
    root.append(rect);
  }
  root.append(copy);
  return { svg: new XMLSerializer().serializeToString(root), frame };
}

/** Draws the picture into a PNG of the given size. */
export async function drawPng(picture: Picture, size: PngSize): Promise<Blob> {
  const url = URL.createObjectURL(
    new Blob([picture.svg], { type: "image/svg+xml" }),
  );
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob === null) reject(new Error("the PNG could not be made"));
        else resolve(blob);
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/*
 * Every style the canvas gives by its rules is written on the element itself: a picture
 * opened on its own has neither the rules nor the variables of the theme. Only values that
 * differ from what SVG does anyway are written, to keep large graphs small.
 */
const SHAPE_STYLES = ["fill", "stroke", "opacity"] as const;
const STROKE_STYLES = [
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
] as const;
const TEXT_STYLES = [
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "paint-order",
] as const;
const DEFAULTS: Readonly<Record<string, string>> = {
  stroke: "none",
  opacity: "1",
  "stroke-dasharray": "none",
  "stroke-linecap": "butt",
  "stroke-linejoin": "miter",
  "text-anchor": "start",
  "paint-order": "normal",
};

/** Writes the styles, then drops what only the page uses; gives the fonts the text uses. */
function inlineStyles(drawing: SVGGElement): Set<string> {
  const used = new Set<string>();
  // Read all before changing any: the rules match on the classes that are dropped below.
  const styles = [...drawing.querySelectorAll("*")].map((element) => {
    if (element.tagName === "g") return [element, ""] as const;
    const computed = getComputedStyle(element);
    const names: string[] = [...SHAPE_STYLES];
    if (computed.getPropertyValue("stroke") !== "none") {
      names.push(...STROKE_STYLES);
    }
    if (element.tagName === "text") {
      names.push(...TEXT_STYLES);
      used.add(
        faceKey({
          family: firstFamily(computed.fontFamily),
          weight: computed.fontWeight,
        }),
      );
    }
    const style = names
      .map((name) => [name, computed.getPropertyValue(name)] as const)
      .filter(([name, value]) => value !== "" && DEFAULTS[name] !== value)
      .map(([name, value]) => `${name}: ${value}`)
      .join("; ");
    return [element, style] as const;
  });
  for (const element of [drawing, ...drawing.querySelectorAll("*")]) {
    for (const { name } of [...element.attributes]) {
      if (
        name === "class" ||
        name === "style" ||
        name.startsWith("data-") ||
        name.startsWith("aria-")
      ) {
        element.removeAttribute(name);
      }
    }
  }
  for (const [element, style] of styles) {
    if (style !== "") element.setAttribute("style", style);
  }
  return used;
}

interface Face {
  readonly family: string;
  /** As the computed style gives it; the variable Inter serves every weight. */
  readonly weight: string;
}

interface FontFile extends Face {
  readonly url: string;
}

const FACES: readonly FontFile[] = [
  { family: "Inter", weight: "*", url: interUrl },
  { family: "JetBrains Mono", weight: "400", url: monoRegularUrl },
  { family: "JetBrains Mono", weight: "500", url: monoMediumUrl },
  { family: "JetBrains Mono", weight: "600", url: monoSemiboldUrl },
];

const faceKey = ({ family, weight }: Face): string =>
  family === "Inter" ? "Inter" : `${family} ${weight}`;

const firstFamily = (families: string): string =>
  (families.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");

async function fontFaceRule(face: FontFile): Promise<string> {
  const response = await fetch(face.url);
  if (!response.ok)
    throw new Error(`font ${face.url}: ${String(response.status)}`);
  const data = await dataUrl(await response.blob());
  const weight = face.family === "Inter" ? "100 900" : face.weight;
  return `@font-face { font-family: "${face.family}"; font-weight: ${weight}; src: url("${data}") format("woff2"); }`;
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const { result } = reader;
      if (typeof result !== "string") {
        reject(new Error("no data URL"));
        return;
      }
      // The server may not call it a font; the picture must.
      resolve(
        `data:font/woff2;base64,${result.slice(result.indexOf(",") + 1)}`,
      );
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("the font could not be read"));
    };
    reader.readAsDataURL(blob);
  });
}

/** Saves a file through the browser, without sending it anywhere. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers read the URL only after click() returns.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30_000);
}
