import type { EdgeId, Graph, GraphEdge, GraphNode, NodeId } from "../graph.ts";
import { MAX_EDGES, MAX_NODES } from "../limits.ts";
import {
  detect,
  type Detection,
  type DetectionOverrides,
  type Header,
  nodesOf,
} from "./detect.ts";
import {
  type DataLine,
  type Diagnostic,
  readLines,
  splitLines,
  textCpError,
  tooManyNodes,
} from "./lines.ts";
import { detectNames, parseNamed } from "./named.ts";

export interface ParseOptions {
  /** Cannot be detected from the text; undirected unless the user turns it on. */
  readonly directed?: boolean;
  readonly overrides?: DetectionOverrides;
}

export interface ParseResult {
  /** Undefined when the text is over the size limit: keep the current graph (D32). */
  readonly graph: Graph | undefined;
  readonly detection: Detection;
  /** In line order. Lines with an error are skipped; the rest is still in the graph. */
  readonly diagnostics: readonly Diagnostic[];
}

/** Reads CP text by the rules of spec 3.1. Never throws: every text gives a result. */
export function parseCpText(
  text: string,
  options: ParseOptions = {},
): ParseResult {
  const lines = splitLines(text);
  if (options.overrides?.names ?? detectNames(lines)) {
    return parseNamed(lines, options);
  }
  const { data, firstLine, errors } = readLines(lines);
  const first = data[0]?.line === firstLine ? data[0] : undefined;
  const { detection, header, body } = detect(
    data,
    first,
    options.overrides ?? {},
  );

  const diagnostics = [...errors];
  const finish = (graph: Graph | undefined): ParseResult => ({
    graph,
    detection,
    diagnostics: diagnostics.sort((a, b) => a.line - b.line),
  });

  if (
    first !== undefined &&
    header === undefined &&
    detection.header !== "none"
  ) {
    diagnostics.push(textCpError(first.line, "notAHeader"));
  }
  if (header !== undefined && header.n > MAX_NODES) {
    diagnostics.push(tooManyNodes(header.line, header.n));
    return finish(undefined);
  }

  const { indexBase, weighted } = detection;
  const edges = new Map<EdgeId, GraphEdge>();
  let n = header?.n ?? 0;

  for (const line of body) {
    const error = checkLine(line, detection, header, edges.size);
    if (error !== undefined) {
      diagnostics.push(error);
      continue;
    }

    if (header === undefined) {
      // Nodes are contiguous (D16), so the largest index decides how many there are.
      const needed = Math.max(...nodesOf(line)) - indexBase + 1;
      if (needed > MAX_NODES) {
        diagnostics.push(tooManyNodes(line.line, needed));
        return finish(undefined);
      }
      n = Math.max(n, needed);
    }

    const [u, v, w] = line.values;
    if (v === undefined) continue;
    if (edges.size === MAX_EDGES) {
      diagnostics.push(
        textCpError(line.line, "tooManyEdges", { max: MAX_EDGES }),
      );
      return finish(undefined);
    }
    const id = edges.size;
    edges.set(id, {
      id,
      u: u - indexBase,
      v: v - indexBase,
      ...(w === undefined ? {} : { w }),
    });
  }

  if (header !== undefined && edges.size < header.edges) {
    diagnostics.push({
      line: header.line,
      severity: "warning",
      msg: "textCp.warning.missingEdges",
      args: { expected: header.edges, actual: edges.size },
    });
  }

  const nodes = new Map<NodeId, GraphNode>();
  for (let id = 0; id < n; id++) nodes.set(id, { id });
  return finish({
    directed: options.directed ?? false,
    weighted,
    indexBase,
    nodes,
    edges,
    nextEdgeId: edges.size,
  });
}

/** The error that makes a readable line unusable, given the detected format. */
function checkLine(
  line: DataLine,
  { indexBase, weighted }: Detection,
  header: Header | undefined,
  edgeCount: number,
): Diagnostic | undefined {
  const actual = line.values.length;
  const expected = weighted ? 3 : 2;
  if (actual !== 1 && actual !== expected) {
    return textCpError(line.line, "wrongColumns", { expected, actual });
  }

  for (const node of nodesOf(line)) {
    if (header !== undefined) {
      if (node < indexBase || node >= header.n + indexBase) {
        return textCpError(line.line, "nodeOutsideHeader", {
          node,
          n: header.n,
          base: indexBase,
        });
      }
    } else if (node < indexBase) {
      return textCpError(line.line, "nodeBelowBase", { node, base: indexBase });
    }
  }

  if (actual !== 1 && header !== undefined && edgeCount >= header.edges) {
    return textCpError(line.line, "extraEdge", { expected: header.edges });
  }
  return undefined;
}
