import type { EdgeKind } from "../../algorithms/types.ts";
import type { EdgeId, Graph, NodeId } from "../../core/graph.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t } from "../../i18n/index.ts";

const KINDS = ["tree", "back", "forward", "cross"] as const;

/** The edges found so far, grouped by what they are in the search tree (spec 4.1). */
export function EdgeKinds({
  graph,
  kinds,
}: {
  readonly graph: Graph;
  readonly kinds: ReadonlyMap<EdgeId, EdgeKind>;
}) {
  const label = (v: NodeId) =>
    nodeLabel(graph, graph.nodes.get(v) ?? { id: v });
  const rows = KINDS.map((kind) => ({
    kind,
    edges: [...graph.edges.values()].filter(({ id }) => kinds.get(id) === kind),
  })).filter(({ edges }) => edges.length > 0);

  return (
    <section aria-labelledby="edge-kinds-heading">
      <h2 id="edge-kinds-heading" className="panel-heading">
        {t("player.edgeKinds")}
      </h2>
      <dl className="edge-kinds">
        {rows.map(({ kind, edges }) => (
          <div key={kind}>
            <dt>{t(`player.kinds.${kind}`)}</dt>
            <dd>
              {edges
                .map(({ u, v }) =>
                  [label(u), label(v)].join(graph.directed ? "→" : "–"),
                )
                .join(", ")}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
