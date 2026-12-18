import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { ImporterEntry } from "../../importers/types.ts";
import { t, translate } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import type { ImportFailure, ImportFlow } from "./import-flow.ts";
import "./import.css";

/** Asks the chosen importer's input: text, a file or both (D53). */
export function ImportDialog({ session }: { readonly session: EditorSession }) {
  const flow = session.importFlow;
  const stage = useStore(flow.state, (s) => s.stage);
  const open = stage.kind === "input" || stage.kind === "loading";
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="import-dialog"
      aria-labelledby="import-heading"
      onCancel={(event) => {
        // Escape cancels a running import first, as the Cancel button does.
        event.preventDefault();
        flow.cancel();
      }}
    >
      {open && (
        <ImportForm
          // A new form for another importer, so nothing typed for one goes to the next.
          key={stage.entry.id}
          flow={flow}
          entry={stage.entry}
          loading={stage.kind === "loading"}
          progress={stage.kind === "loading" ? stage.progress : undefined}
          failure={stage.kind === "input" ? stage.failure : undefined}
        />
      )}
    </dialog>
  );
}

function ImportForm({
  flow,
  entry,
  loading,
  progress,
  failure,
}: {
  readonly flow: ImportFlow;
  readonly entry: ImporterEntry;
  readonly loading: boolean;
  readonly progress: number | undefined;
  readonly failure: ImportFailure | undefined;
}) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | undefined>(undefined);
  const takesText = entry.accepts.includes("text");
  const takesFile = entry.accepts.includes("file");
  const ready = file !== undefined || (takesText && text.trim() !== "");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || loading) return;
        void flow.submit(
          file === undefined ? { kind: "text", text } : { kind: "file", file },
        );
      }}
    >
      <h2 id="import-heading">
        {t("import.heading", { name: translate({ msg: entry.name }) })}
      </h2>
      <fieldset className="import-fields" disabled={loading}>
        {takesText && (
          <label>
            {t("import.paste")}
            <textarea
              className="import-text"
              value={text}
              rows={8}
              spellCheck={false}
              autoFocus
              onChange={(event) => {
                setText(event.target.value);
              }}
            />
          </label>
        )}
        {takesFile && (
          <label>
            {takesText ? t("import.file") : t("import.chooseFile")}
            <input
              type="file"
              onChange={(event) => {
                setFile(event.target.files?.[0]);
              }}
            />
          </label>
        )}
      </fieldset>
      {failure !== undefined && (
        <p className="import-failure" role="alert">
          {failureText(failure)}
        </p>
      )}
      {loading && (
        <p className="import-working" role="status">
          {t("import.working")}
          <progress
            max={1}
            {...(progress === undefined ? {} : { value: progress })}
            aria-label={t("import.working")}
          />
        </p>
      )}
      <div className="import-actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            flow.cancel();
          }}
        >
          {t("import.cancel")}
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!ready || loading}
        >
          {t("import.submit")}
        </button>
      </div>
    </form>
  );
}

function failureText({ reason, line }: ImportFailure): string {
  const message = translate(reason);
  return line === undefined ? message : t("import.atLine", { line, message });
}
