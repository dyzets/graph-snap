import { useEffect, useId, useRef, useState } from "react";
import { useStore } from "zustand";
import { randomGraph } from "../../core/random-graph.ts";
import { t } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { Toggle } from "../Toggle.tsx";
import { openNewGraph } from "./new-graph.ts";
import {
  DEFAULT_FIELDS,
  type NumberField,
  type RandomFields,
  type RandomForm,
  readRandomForm,
} from "./random-form.ts";
import "./random-dialog.css";

/** Asks what kind of random graph to make, and opens it (D68). */
export function RandomDialog({ session }: { readonly session: EditorSession }) {
  const open = useStore(session.view, (s) => s.randomOpen);
  const dialog = useRef<HTMLDialogElement>(null);
  // Kept while the page is open, to make several alike.
  const [last, setLast] = useState<RandomFields | undefined>(undefined);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const close = () => {
    session.view.setState({ randomOpen: false });
  };
  return (
    <dialog
      ref={dialog}
      className="random-dialog"
      aria-labelledby="random-heading"
      onClose={(event) => {
        if (!event.currentTarget.open) close();
      }}
    >
      <h2 id="random-heading">{t("random.heading")}</h2>
      {open && (
        <Form session={session} last={last} close={close} onUse={setLast} />
      )}
    </dialog>
  );
}

function Form({
  session,
  last,
  close,
  onUse,
}: {
  readonly session: EditorSession;
  readonly last: RandomFields | undefined;
  readonly close: () => void;
  readonly onUse: (fields: RandomFields) => void;
}) {
  const [fields, setFields] = useState<RandomFields>(() => {
    const { indexBase, weighted } = session.store.getState().editor.graph;
    return last ?? { ...DEFAULT_FIELDS, indexBase, weighted };
  });
  const form = readRandomForm(fields);
  const change = (changes: Partial<RandomFields>) => {
    setFields({ ...fields, ...changes });
  };
  const number = (
    field: NumberField,
    changes: (text: string) => Partial<RandomFields>,
  ) => (
    <NumberInput
      field={field}
      form={form}
      value={field === "edges" ? form.edges : fields[field]}
      disabled={field === "edges" && fields.tree}
      onChange={(text) => {
        change(changes(text));
      }}
    />
  );

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.options === undefined) return;
        const { directed } = session.store.getState().editor.graph;
        openNewGraph(
          session,
          randomGraph({ ...form.options, directed }, Math.random),
        );
        onUse(fields);
        close();
      }}
    >
      <div className="random-fields">
        {number("nodes", (nodes) => ({
          nodes,
          edgesTyped: false,
        }))}
        {number("components", (components) => ({
          components,
          edgesTyped: false,
        }))}
        {number("edges", (edges) => ({ edges, edgesTyped: true }))}
      </div>
      <Toggle
        label={t("random.tree")}
        on={fields.tree}
        onChange={(tree) => {
          change({ tree, edgesTyped: false });
        }}
      />
      <div className="flag-row">
        <span>{t("input.numbering")}</span>
        <div
          className="flag-choice"
          role="group"
          aria-label={t("input.numbering")}
        >
          {([0, 1] as const).map((base) => (
            <button
              key={base}
              type="button"
              className="btn btn-toggle"
              aria-pressed={base === fields.indexBase}
              onClick={() => {
                change({ indexBase: base });
              }}
            >
              {t(base === 0 ? "input.base0" : "input.base1")}
            </button>
          ))}
        </div>
      </div>
      <Toggle
        label={t("input.weighted")}
        on={fields.weighted}
        onChange={(weighted) => {
          change({ weighted });
        }}
      />
      {fields.weighted && (
        <div className="random-fields">
          {number("minWeight", (minWeight) => ({ minWeight }))}
          {number("maxWeight", (maxWeight) => ({ maxWeight }))}
        </div>
      )}
      <div className="random-buttons">
        <button type="button" className="btn" onClick={close}>
          {t("random.cancel")}
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={form.options === undefined}
        >
          {t("random.create")}
        </button>
      </div>
    </form>
  );
}

function NumberInput({
  field,
  form,
  value,
  disabled,
  onChange,
}: {
  readonly field: NumberField;
  readonly form: RandomForm;
  readonly value: string;
  readonly disabled: boolean;
  readonly onChange: (text: string) => void;
}) {
  const id = useId();
  const invalid = form.invalid.has(field);
  const range = form.ranges[field];
  const weight = field === "minWeight" || field === "maxWeight";
  return (
    <label className="random-field">
      {t(`random.${field}`)}
      <input
        type="number"
        step={1}
        value={value}
        disabled={disabled}
        autoFocus={field === "nodes"}
        aria-invalid={invalid}
        aria-describedby={id}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <span id={id} className="random-range" aria-live="polite">
        {range === undefined || (weight && !invalid)
          ? ""
          : t(invalid ? "random.outside" : "random.range", {
              min: range.min,
              max: range.max,
            })}
      </span>
    </label>
  );
}
