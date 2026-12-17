import type { Graph } from "./graph.ts";
import type { I18nMessage } from "./i18n-key.ts";

// The largest graph accepted anywhere (D31, D32, D34). A node count is only a number, so
// without a limit a tiny input could ask for a billion nodes and freeze the tab.
export const MAX_NODES = 2_000;
export const MAX_EDGES = 10_000;

/** Why the graph is too large, with the same messages as the text box, or undefined. */
export function limitProblem({ nodes, edges }: Graph): I18nMessage | undefined {
  if (nodes.size > MAX_NODES) {
    return {
      msg: "textCp.error.tooManyNodes",
      args: { count: nodes.size, max: MAX_NODES },
    };
  }
  if (edges.size > MAX_EDGES) {
    return { msg: "textCp.error.tooManyEdges", args: { max: MAX_EDGES } };
  }
  return undefined;
}
