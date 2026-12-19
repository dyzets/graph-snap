import type { Graph } from "../graph.ts";
import { nodeNames } from "../node-name.ts";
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
 * indexBase as an override when reading it back (D33), and with `named`, names too (D64).
 */
export function serializeCpText(
  graph: Graph,
  header: HeaderStyle,
  named = false,
): SerializedText {
  const n = graph.nodes.size;
  const m = graph.edges.size;
  const names = named
    ? nodeNames(graph)
    : [...graph.nodes.keys()].map((id) => String(id + graph.indexBase));
  const edges = edgeLines(graph, names);
  const order = named ? nodeLines(graph, names) : { first: [], last: [] };
  const body = [...order.first, ...edges, ...order.last];

  if (header === "n" && n >= 1 && m === n - 1) {
    return { text: [String(n), ...body].join("\n"), header };
  }
  if (header === "none") {
    const text = (named ? body : [...edges, ...lastNodeLine(graph)]).join("\n");
    // The edge "1 2" alone would be read as the header "1 node, 2 edges".
    const read = parseCpText(text, { overrides: { names: named } });
    if (read.detection.header === "none") return { text, header };
  }
  return {
    text: [`${String(n)} ${String(m)}`, ...body].join("\n"),
    header: "n-m",
  };
}

/**
 * Names are numbered in the order they appear, so that the text gives the same order back:
 * when the edges alone would not, every node is listed before them, and otherwise only the
 * nodes without edges, after them.
 */
function nodeLines(
  { edges }: Graph,
  names: readonly string[],
): { readonly first: readonly string[]; readonly last: readonly string[] } {
  let next = 0;
  for (const { u, v } of edges.values()) {
    for (const id of [u, v]) {
      if (id > next) return { first: names, last: [] };
      if (id === next) next++;
    }
  }
  return { first: [], last: names.slice(next) };
}

function edgeLines(
  { edges, weighted }: Graph,
  names: readonly string[],
): string[] {
  return [...edges.values()].map(({ u, v, w }) => {
    const ends = `${names[u] ?? ""} ${names[v] ?? ""}`;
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
