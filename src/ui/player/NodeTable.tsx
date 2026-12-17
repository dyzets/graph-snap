import type { Graph, NodeId } from "../../core/graph.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t, translate } from "../../i18n/index.ts";
import type { PlayerState } from "../../player/state.ts";

/** One row per node, with a column for every table of the algorithm, such as d[]. */
export function NodeTable({
  graph,
  now,
}: {
  readonly graph: Graph;
  readonly now: PlayerState;
}) {
  const tables = [...now.tables];
  return (
    <table className="node-table" aria-label={t("player.values")}>
      <thead>
        <tr>
          <th scope="col">{t("player.node")}</th>
          {tables.map(([name]) => (
            <th key={name} scope="col">
              {translate({ msg: name })}
            </th>
          ))}
          <th scope="col">{t("player.state")}</th>
        </tr>
      </thead>
      <tbody>
        {[...graph.nodes.values()].map((node) => {
          const { id } = node;
          const current = now.examinedNodes.has(id);
          return (
            <tr key={id} className={current ? "node-table-current" : undefined}>
              <th scope="row">{nodeLabel(graph, node)}</th>
              {tables.map(([name, values]) => (
                <td key={name} className="node-table-value">
                  {values[id] ?? ""}
                </td>
              ))}
              <td className="node-table-state">{stateOf(now, id)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** In words and signs, so that color is never the only difference (spec 4.4). */
function stateOf(now: PlayerState, id: NodeId): string {
  if (now.examinedNodes.has(id)) return `● ${t("player.current")}`;
  if (now.finished.has(id)) return `✓ ${t("player.finished")}`;
  return now.labels.has(id) ? t("player.reached") : "–";
}
