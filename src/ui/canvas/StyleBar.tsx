import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { Graph } from "../../core/graph.ts";
import { nodeLabel } from "../../core/node-label.ts";
import { t } from "../../i18n/index.ts";
import type { CanvasSession } from "../editor-session.ts";
import { styleEdge, styleNode } from "./edits.ts";
import { labelChange, MAX_LABEL_LENGTH, SWATCHES } from "./style-choices.ts";
import type { Selection } from "./view-store.ts";

/** Label and color of the selected node or edge (D51). */
export function StyleBar({ session }: { readonly session: CanvasSession }) {
  const selection = useStore(session.view, (s) => s.selection);
  const graph = useStore(session.store, (s) => s.editor.graph);
  if (selection === undefined) return null;
  const item =
    selection.kind === "node"
      ? graph.nodes.get(selection.id)
      : graph.edges.get(selection.id);
  if (item === undefined) return null;

  const setColor = (color: string | null) => {
    if (selection.kind === "node") styleNode(session, selection.id, { color });
    else styleEdge(session, selection.id, { color });
  };
  return (
    <div
      className="style-bar"
      role="group"
      aria-label={heading(graph, selection)}
    >
      {selection.kind === "node" && (
        // A new field for another node, so that a half-typed label is not carried over.
        <LabelField key={selection.id} session={session} id={selection.id} />
      )}
      <ColorChoice color={item.color} onChange={setColor} />
    </div>
  );
}

function heading(graph: Graph, selection: Selection): string {
  if (selection.kind === "node") {
    const node = graph.nodes.get(selection.id);
    return t("style.node", { label: node ? nodeLabel(graph, node) : "" });
  }
  const edge = graph.edges.get(selection.id);
  const end = (id: number | undefined) => {
    const node = id === undefined ? undefined : graph.nodes.get(id);
    return node ? nodeLabel(graph, node) : "";
  };
  return t("style.edge", { u: end(edge?.u), v: end(edge?.v) });
}

function LabelField({
  session,
  id,
}: {
  readonly session: CanvasSession;
  readonly id: number;
}) {
  const graph = useStore(session.store, (s) => s.editor.graph);
  const requests = useStore(session.view, (s) => s.labelRequests);
  const node = graph.nodes.get(id);
  const saved = node?.label ?? "";
  const [text, setText] = useState(saved);
  const field = useRef<HTMLInputElement>(null);
  // Escape leaves the field, whose blur would otherwise save what was typed.
  const cancelled = useRef(false);
  // Undo, or a label set from elsewhere, shows in the field unless the user is typing.
  const [shown, setShown] = useState(saved);
  if (saved !== shown) {
    setShown(saved);
    if (document.activeElement !== field.current) setText(saved);
  }

  useEffect(() => {
    if (requests === 0) return;
    field.current?.focus();
    field.current?.select();
  }, [requests]);

  const save = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const current = session.store.getState().editor.graph;
    const now = current.nodes.get(id);
    if (now === undefined) return;
    const label = labelChange(current, now, text);
    if (label !== undefined) styleNode(session, id, { label });
    setText(label === undefined ? text.trim() : (label ?? ""));
  };

  return (
    <label className="style-label">
      {t("style.label")}
      <input
        ref={field}
        className="style-label-input"
        value={text}
        maxLength={MAX_LABEL_LENGTH}
        placeholder={node ? String(node.id + graph.indexBase) : ""}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setText(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            save();
          } else if (event.key === "Escape") {
            // Only the typing is dropped: the page ignores keys typed into a field, so the
            // selection stays.
            cancelled.current = true;
            setText(saved);
            event.currentTarget.blur();
          }
        }}
        onBlur={save}
      />
    </label>
  );
}

function ColorChoice({
  color,
  onChange,
}: {
  readonly color: string | undefined;
  readonly onChange: (color: string | null) => void;
}) {
  const current = color?.toUpperCase();
  const custom =
    current !== undefined && !SWATCHES.some((s) => s.color === current);
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;

  // Uncontrolled, so that moving inside the picker does not redraw the bar.
  useEffect(() => {
    if (picker.current)
      picker.current.value = (current ?? "#808080").toLowerCase();
  }, [current]);

  // React's onChange fires on every move inside the picker; only the final color counts.
  useEffect(() => {
    const input = picker.current;
    if (input === null) return;
    const done = () => {
      latest.current(input.value.toUpperCase());
    };
    input.addEventListener("change", done);
    return () => {
      input.removeEventListener("change", done);
    };
  }, []);

  return (
    <div className="style-colors" role="group" aria-label={t("style.color")}>
      <button
        type="button"
        className="style-default"
        aria-pressed={current === undefined}
        onClick={() => {
          onChange(null);
        }}
      >
        {t("style.default")}
      </button>
      {SWATCHES.map((swatch) => (
        <button
          key={swatch.name}
          type="button"
          className="style-swatch"
          style={{ backgroundColor: swatch.color }}
          aria-label={t(`style.colors.${swatch.name}`)}
          title={t(`style.colors.${swatch.name}`)}
          aria-pressed={current === swatch.color}
          onClick={() => {
            onChange(swatch.color);
          }}
        />
      ))}
      <label
        className={
          custom
            ? "style-swatch style-custom chosen"
            : "style-swatch style-custom"
        }
        title={t("style.other")}
        style={custom ? { backgroundColor: current } : undefined}
      >
        <input
          ref={picker}
          type="color"
          aria-label={
            custom
              ? t("style.otherChosen", { color: current })
              : t("style.other")
          }
        />
      </label>
    </div>
  );
}
