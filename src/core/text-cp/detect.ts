import type { DataLine } from "./lines.ts";

export type HeaderStyle = "n-m" | "n" | "none";

/** What the "Detected" line shows. Directed is never detected, only chosen (spec 3.1). */
export interface Detection {
  readonly header: HeaderStyle;
  readonly indexBase: 0 | 1;
  readonly weighted: boolean;
  /** The nodes are names, not numbers (D64). Missing: numbers. */
  readonly names?: boolean;
}

/** The user's choices on the "Detected" line; a missing one is detected. */
export type DetectionOverrides = Partial<Detection>;

export interface Header {
  readonly line: number;
  readonly n: number;
  /** m, or n − 1 for a tree header. */
  readonly edges: number;
}

export interface DetectedText {
  readonly detection: Detection;
  /** Missing when there is no header, or the first line cannot be the chosen kind. */
  readonly header: Header | undefined;
  /** Every readable line except the header. */
  readonly body: readonly DataLine[];
}

export const nodesOf = ({ values }: DataLine): readonly number[] =>
  values.length === 1 ? values : [values[0], values[1]];

/**
 * Applies the rules of spec 3.1 in order: header, numbering, weighted. `first` is the
 * first data line of the text, or undefined when that line cannot be read.
 */
export function detect(
  data: readonly DataLine[],
  first: DataLine | undefined,
  overrides: DetectionOverrides,
): DetectedText {
  const rest = first === undefined ? data : data.slice(1);
  const style = overrides.header ?? detectHeader(first, rest);
  const header = first === undefined ? undefined : readHeader(first, style);
  // A first line that cannot be the header the user chose is an error, not an edge.
  const body = style === "none" ? data : rest;

  const indexBase =
    overrides.indexBase ??
    (body.some((line) => nodesOf(line).includes(0)) ? 0 : 1);

  let two = 0;
  let three = 0;
  for (const { values } of body) {
    if (values.length === 2) two++;
    else if (values.length === 3) three++;
  }
  // three > 0 because 0 ≥ 0 would call a text without edges weighted (D32).
  const weighted = overrides.weighted ?? (three > 0 && three >= two);

  return { detection: { header: style, indexBase, weighted }, header, body };
}

function readHeader(first: DataLine, style: HeaderStyle): Header | undefined {
  const { line, values } = first;
  if (style === "n-m" && values.length === 2) {
    return { line, n: values[0], edges: values[1] };
  }
  if (style === "n" && values.length === 1 && values[0] >= 1) {
    return { line, n: values[0], edges: values[0] - 1 };
  }
  return undefined;
}

function detectHeader(
  first: DataLine | undefined,
  rest: readonly DataLine[],
): HeaderStyle {
  if (first === undefined) return "none";
  const style = first.values.length === 1 ? "n" : "n-m";
  const header = readHeader(first, style);
  if (header === undefined) return "none";

  // "≤" and not "=", so the reading does not flip while edges are being typed (D19).
  const edges = rest.filter(({ values }) => values.length > 1).length;
  return edges <= header.edges && nodesFit(rest, header.n) ? style : "none";
}

/** Every node lies in 0..n−1, or every node lies in 1..n. */
function nodesFit(lines: readonly DataLine[], n: number): boolean {
  let min = Infinity;
  let max = -Infinity;
  for (const line of lines) {
    for (const node of nodesOf(line)) {
      min = Math.min(min, node);
      max = Math.max(max, node);
    }
  }
  return max <= n - 1 || (min >= 1 && max <= n);
}
