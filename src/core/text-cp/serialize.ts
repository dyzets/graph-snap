import type { Graph } from "../graph.ts";
import type { HeaderStyle } from "./detect.ts";
import { parseCpText } from "./parse.ts";

export interface SerializedText {
  readonly text: string;
  /** The style used: the one asked for, or "n-m" when that one does not fit. */
  readonly header: HeaderStyle;
}

/**
 * Writes the canonical form of spec 3.1, keeping the header style in use while it still
 * describes the graph. The text does not always show the numbering, so pass the graph's
 * indexBase as an override when reading it back (D33).
 */
export function serializeCpText(
  graph: Graph,
  header: HeaderStyle,
): SerializedText {
  const n = graph.nodes.size;
  const m = graph.edges.size;
  const edges = edgeLines(graph);

  if (header === "n" && n >= 1 && m === n - 1) {
    return { text: [String(n), ...edges].join("\n"), header };
  }
  if (header === "none") {
    const text = [...edges, ...lastNodeLine(graph)].join("\n");
    // The edge "1 2" alone would be read as the header "1 node, 2 edges".
    if (parseCpText(text).detection.header === "none") return { text, header };
  }
  return {
    text: [`${String(n)} ${String(m)}`, ...edges].join("\n"),
    header: "n-m",
  };
}

function edgeLines({ edges, weighted, indexBase }: Graph): string[] {
  return [...edges.values()].map(({ u, v, w }) => {
    const ends = `${String(u + indexBase)} ${String(v + indexBase)}`;
    return weighted && w !== undefined ? `${ends} ${String(w)}` : ends;
  });
}

/** Without a header the largest index gives the node count, so it must appear. */
function lastNodeLine({ nodes, edges, indexBase }: Graph): string[] {
  const last = nodes.size - 1;
  if (last < 0) return [];
  for (const { u, v } of edges.values()) {
    if (u === last || v === last) return [];
  }
  return [String(last + indexBase)];
}
