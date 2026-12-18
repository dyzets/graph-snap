import type { EditorState } from "../../core/graph.ts";
import { encodeGraphJSON } from "../../core/graph-json.ts";

export type ExportFormat = "png" | "svg" | "json";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Room around the drawing, in units of the graph (D49). */
export const PICTURE_MARGIN = 24;

/** Browsers refuse a larger canvas: 16,384 a side, and 4096² pixels on iOS Safari. */
export const MAX_PNG_SIDE = 16_384;
export const MAX_PNG_AREA = 4_096 * 4_096;

/**
 * The part of the graph a picture shows, in whole units so that 1× gives whole pixels and
 * lines stay sharp.
 */
export function pictureFrame(drawing: Box): Box {
  const x = Math.floor(drawing.x - PICTURE_MARGIN);
  const y = Math.floor(drawing.y - PICTURE_MARGIN);
  return {
    x,
    y,
    width: Math.ceil(drawing.x + drawing.width + PICTURE_MARGIN) - x,
    height: Math.ceil(drawing.y + drawing.height + PICTURE_MARGIN) - y,
  };
}

export interface PngSize {
  /** Pixels per unit, which may be less than the one asked for (D49). */
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly reduced: boolean;
}

export function pngSize(
  frame: Pick<Box, "width" | "height">,
  wanted: number,
): PngSize {
  const limit = Math.min(
    MAX_PNG_SIDE / frame.width,
    MAX_PNG_SIDE / frame.height,
    Math.sqrt(MAX_PNG_AREA / (frame.width * frame.height)),
  );
  const scale = Math.min(wanted, limit);
  // Rounded down, so that rounding never takes a side over the limit.
  return {
    scale,
    width: Math.max(1, Math.floor(frame.width * scale)),
    height: Math.max(1, Math.floor(frame.height * scale)),
    reduced: scale < wanted,
  };
}

export const exportFileName = (format: ExportFormat): string =>
  `graph.${format}`;

/** The whole state with exact positions, for a backup (spec 7.1). */
export const graphFileText = (state: EditorState): string =>
  `${JSON.stringify(encodeGraphJSON(state), null, 2)}\n`;
