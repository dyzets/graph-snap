import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { nodeLabel } from "../../core/node-label.ts";
import { MAX_NAME_LENGTH } from "../../core/node-name.ts";
import { t } from "../../i18n/index.ts";
import type { CanvasSession } from "../editor-session.ts";
import { labelNode } from "./edits.ts";
import { labelChange } from "./style-choices.ts";

/** The label of the selected node (D51); colors have a bar of their own (D66). */
export function StyleBar({ session }: { readonly session: CanvasSession }) {
  const selection = useStore(session.view, (s) => s.selection);
  const graph = useStore(session.store, (s) => s.editor.graph);
  const node =
    selection?.kind === "node" ? graph.nodes.get(selection.id) : undefined;
  if (node === undefined) return null;

  return (
    <div
      className="style-bar"
      role="group"
      aria-label={t("style.node", { label: nodeLabel(graph, node) })}
    >
      {/* A new field for another node, so that a half-typed label is not carried over. */}
      <LabelField key={node.id} session={session} id={node.id} />
    </div>
  );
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
    if (label !== undefined) labelNode(session, id, label);
    // What was saved, which may differ from what was typed (D64).
    const after = session.store.getState().editor.graph.nodes.get(id);
    setText(after?.label ?? "");
  };

  return (
    <label className="style-label">
      {t("style.label")}
      <input
        ref={field}
        className="style-label-input"
        value={text}
        maxLength={MAX_NAME_LENGTH}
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
