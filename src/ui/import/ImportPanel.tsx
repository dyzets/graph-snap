import { useStore } from "zustand";
import type { Graph } from "../../core/graph.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t, translate } from "../../i18n/index.ts";
import type { ImportWarning } from "../../importers/types.ts";
import type { NodeOrigins } from "./follow-nodes.ts";
import { DrawingPanel } from "../drawing/DrawingPanel.tsx";
import { type ImportDraft, nodeNow } from "./import-draft.ts";

/** In place of the algorithm panel while a draft is shown: what to check (spec 7.4). */
export function ImportPanel({ draft }: { readonly draft: ImportDraft }) {
  const { store, view } = draft.session;
  const graph = useStore(store, (s) => s.editor.graph);
  const { origins, doubt } = useStore(draft.marks);
  const notice = useStore(view, (s) => s.notice);
  const uncertain = doubt.nodes.size + doubt.edges.size;

  return (
    <aside className="import-panel" aria-labelledby="import-panel-heading">
      <h2 id="import-panel-heading" className="panel-heading">
        {t("import.draft.heading")}
      </h2>
      <p>
        {[
          t("graph.nodes", { count: graph.nodes.size }),
          t("graph.edges", { count: graph.edges.size }),
        ].join(" · ")}
      </p>
      <p className="import-hint">{t("import.draft.hint")}</p>
      {uncertain > 0 && (
        <p className="import-doubt">
          {t("import.draft.doubt", { count: uncertain })}
        </p>
      )}
      {notice !== undefined && <p role="alert">{translate(notice)}</p>}
      <section aria-labelledby="import-warnings-heading">
        <h3 id="import-warnings-heading" className="panel-heading">
          {t("import.draft.warnings")}
        </h3>
        {draft.warnings.length === 0 ? (
          <p>{t("import.draft.noWarnings")}</p>
        ) : (
          <ul className="import-warnings">
            {draft.warnings.map((warning, index) => (
              <li key={index}>
                <WarningItem
                  warning={warning}
                  graph={graph}
                  origins={origins}
                  lines={draft.lines}
                  select={(selection) => {
                    view.setState({ selection });
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      <DrawingPanel session={draft.session} drawable={false} />
    </aside>
  );
}

type Select = (
  selection:
    | { readonly kind: "node"; readonly id: number }
    | { readonly kind: "edge"; readonly id: number },
) => void;

/** A warning about a node or an edge selects it; one about a line shows that line. */
function WarningItem({
  warning,
  graph,
  origins,
  lines,
  select,
}: {
  readonly warning: ImportWarning;
  readonly graph: Graph;
  readonly origins: NodeOrigins;
  readonly lines: readonly string[] | undefined;
  readonly select: Select;
}) {
  const message = translate(warning);
  const { node, edge, line } = warning.target ?? {};

  if (node !== undefined) {
    const id = nodeNow(origins, node);
    const found = id === undefined ? undefined : graph.nodes.get(id);
    if (id === undefined || found === undefined) {
      return <Gone message={message} />;
    }
    return (
      <button
        type="button"
        className="import-warning"
        onClick={() => {
          select({ kind: "node", id });
        }}
      >
        <span className="import-target">
          {t("import.draft.node", { label: nodeLabel(graph, found) })}
        </span>
        {message}
      </button>
    );
  }

  if (edge !== undefined) {
    const found = graph.edges.get(edge);
    if (found === undefined) return <Gone message={message} />;
    const label = (id: number) => {
      const end = graph.nodes.get(id);
      return end === undefined ? String(id) : nodeLabel(graph, end);
    };
    return (
      <button
        type="button"
        className="import-warning"
        onClick={() => {
          select({ kind: "edge", id: edge });
        }}
      >
        <span className="import-target">
          {t("import.draft.edge", { u: label(found.u), v: label(found.v) })}
        </span>
        {message}
      </button>
    );
  }

  const text = line === undefined ? undefined : lines?.[line - 1];
  return (
    <div className="import-warning">
      {line !== undefined && (
        <span className="import-target">
          {t("import.draft.line", { line })}
        </span>
      )}
      {text !== undefined && <code className="import-line">{text}</code>}
      {message}
    </div>
  );
}

function Gone({ message }: { readonly message: string }) {
  return (
    <div className="import-warning import-gone">
      <span className="import-target">{t("import.draft.gone")}</span>
      {message}
    </div>
  );
}
