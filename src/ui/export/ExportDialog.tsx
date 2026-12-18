import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { t } from "../../i18n/index.ts";
import { INITIAL_STATE } from "../../player/state.ts";
import type { EditorSession } from "../editor-session.ts";
import { useRunState } from "../player/use-run-state.ts";
import {
  type Box,
  type ExportFormat,
  exportFileName,
  graphFileText,
  pngSize,
} from "./export-frame.ts";
import "./export.css";
import {
  download,
  drawPicture,
  drawPng,
  findDrawing,
  measurePicture,
} from "./picture.ts";

const FORMATS: readonly ExportFormat[] = ["png", "svg", "json"];
const SCALES = [1, 2, 3] as const;

/** Downloads the graph as a picture or as a JSON file (spec 7.1, D49). */
export function ExportDialog({ session }: { readonly session: EditorSession }) {
  const open = useStore(session.view, (s) => s.exportOpen);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const close = () => {
    session.view.setState({ exportOpen: false });
  };
  return (
    <dialog
      ref={dialog}
      className="export-dialog"
      aria-labelledby="export-heading"
      onClose={(event) => {
        if (!event.currentTarget.open) close();
      }}
    >
      <h2 id="export-heading">{t("export.heading")}</h2>
      {/* Measured again on every opening: the graph and the theme may have changed. */}
      {open && <ExportForm session={session} close={close} />}
    </dialog>
  );
}

function ExportForm({
  session,
  close,
}: {
  readonly session: EditorSession;
  readonly close: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("png");
  const [scale, setScale] = useState<number>(2);
  const [transparent, setTransparent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = useRunState(session);
  const running = run !== INITIAL_STATE;
  const editor = useStore(session.store, (s) => s.editor);
  const theme = useStore(session.theme, (s) => s.shown);
  const [frame, setFrame] = useState(measure);
  // The layout may still be settling and a run may be playing: the size shown must be the
  // size downloaded. After the canvas has drawn the change, which is in the same commit.
  useLayoutEffect(() => {
    setFrame(measure());
  }, [editor, theme, run]);

  const picture = format !== "json";
  const size = frame && pngSize(frame, scale);
  const disabled = busy || (picture && frame === undefined);

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await saveAs(session, format, { scale, transparent });
      close();
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      method="dialog"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Choice
        legend={t("export.format")}
        name="export-format"
        options={FORMATS.map((value) => ({
          value,
          label: t(`export.formats.${value}`),
        }))}
        value={format}
        onChange={setFormat}
      />
      {format === "png" && (
        <>
          <Choice
            legend={t("export.scale")}
            name="export-scale"
            options={SCALES.map((value) => ({
              value,
              label: `${String(value)}×`,
            }))}
            value={scale}
            onChange={setScale}
          />
          <label className="export-check">
            <input
              type="checkbox"
              checked={transparent}
              onChange={(event) => {
                setTransparent(event.currentTarget.checked);
              }}
            />
            {t("export.transparent")}
          </label>
        </>
      )}
      <p className="export-about" aria-live="polite">
        {picture && frame === undefined
          ? t("export.empty")
          : [
              t(`export.about.${format}`),
              format === "png" && size
                ? t(size.reduced ? "export.reducedSize" : "export.size", {
                    width: size.width,
                    height: size.height,
                  })
                : "",
              picture && running ? t("export.withRun") : "",
            ]
              .filter((text) => text !== "")
              .join(" ")}
      </p>
      {failed && (
        <p className="export-error" role="alert">
          {t("export.failed")}
        </p>
      )}
      <div className="export-buttons">
        <button type="button" className="btn" onClick={close}>
          {t("export.cancel")}
        </button>
        <button type="submit" className="btn btn-primary" disabled={disabled}>
          {t(busy ? "export.saving" : "export.download")}
        </button>
      </div>
    </form>
  );
}

function Choice<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  readonly legend: string;
  readonly name: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}) {
  return (
    <fieldset className="export-choice">
      <legend>{legend}</legend>
      <div className="export-options">
        {options.map((option) => (
          <label key={option.value} className="btn btn-toggle">
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => {
                onChange(option.value);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function measure(): Box | undefined {
  const drawing = findDrawing();
  return drawing === null ? undefined : measurePicture(drawing);
}

async function saveAs(
  session: EditorSession,
  format: ExportFormat,
  { scale, transparent }: { scale: number; transparent: boolean },
): Promise<void> {
  const name = exportFileName(format);
  if (format === "json") {
    const text = graphFileText(session.store.getState().editor);
    download(new Blob([text], { type: "application/json" }), name);
    return;
  }
  const drawing = findDrawing();
  const frame = drawing && measurePicture(drawing);
  if (!drawing || !frame) throw new Error("nothing to draw");
  if (format === "svg") {
    const { svg } = await drawPicture(drawing, { background: true });
    download(new Blob([svg], { type: "image/svg+xml" }), name);
    return;
  }
  const size = pngSize(frame, scale);
  const picture = await drawPicture(drawing, {
    background: !transparent,
    size,
  });
  download(await drawPng(picture, size), name);
}
