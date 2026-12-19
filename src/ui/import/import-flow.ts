import { createStore, type StoreApi } from "zustand/vanilla";
import { replaceGraph } from "../../core/commands/index.ts";
import type { I18nMessage } from "../../core/i18n-key.ts";
import { ImportError } from "../../importers/import-error.ts";
import type {
  ImporterEntry,
  ImportInput,
  ImportResult,
} from "../../importers/types.ts";
import { isOutdated } from "../app-update.ts";
import type { EditorSession } from "../editor-session.ts";
import {
  type DraftOptions,
  type ImportDraft,
  openDraft,
} from "./import-draft.ts";
import type { ImporterRunner } from "./importer-runner.ts";

/** Why the input gave no graph, as ImportError tells it (D52). */
export interface ImportFailure {
  readonly reason: I18nMessage;
  readonly line?: number;
}

export type ImportStage =
  | { readonly kind: "closed" }
  /** The dialog asks for the input; after a failure it says why. */
  | {
      readonly kind: "input";
      readonly entry: ImporterEntry;
      readonly failure?: ImportFailure;
    }
  | {
      readonly kind: "loading";
      readonly entry: ImporterEntry;
      /** 0..1, or undefined while the importer has not said. */
      readonly progress: number | undefined;
    }
  | {
      readonly kind: "draft";
      readonly entry: ImporterEntry;
      readonly draft: ImportDraft;
    };

export interface ImportFlowState {
  readonly stage: ImportStage;
}

/** "Import from…": the input dialog, then the draft on the canvas (spec 7.4, D53). */
export interface ImportFlow {
  readonly state: StoreApi<ImportFlowState>;
  /** Opens the input dialog of that importer; nothing while another import is open. */
  choose(entry: ImporterEntry): void;
  submit(input: ImportInput): Promise<void>;
  /** Stops a running import and goes back to the input, or closes the dialog. */
  cancel(): void;
  /** Replaces the open graph with the draft: one undo step. */
  use(): void;
  discard(): void;
}

type OpenSession = Pick<EditorSession, "store" | "view" | "textSync">;

const CLOSED: ImportFlowState = { stage: { kind: "closed" } };

const linesOf = (text: string): readonly string[] => text.split(/\r\n|\r|\n/);

/** The text a warning's line refers to; read only when one does. */
async function inputLines(
  input: ImportInput,
  result: ImportResult,
): Promise<readonly string[] | undefined> {
  if (input.kind === "text") return linesOf(input.text);
  if (input.kind !== "file") return undefined;
  if (!result.warnings.some((w) => w.target?.line !== undefined)) {
    return undefined;
  }
  return linesOf(await input.file.text());
}

export function createImportFlow(
  { store, view, textSync }: OpenSession,
  runner: ImporterRunner,
  draftOptions: DraftOptions = {},
): ImportFlow {
  const state = createStore<ImportFlowState>()(() => CLOSED);
  const stage = () => state.getState().stage;
  // Tells an answer from the import it belongs to, after a cancel or a new import.
  let attempt = 0;

  const close = (): void => {
    const now = stage();
    if (now.kind === "draft") now.draft.dispose();
    state.setState(CLOSED);
  };

  return {
    state,

    choose: (entry) => {
      if (stage().kind !== "closed") return;
      state.setState({ stage: { kind: "input", entry } });
    },

    submit: async (input) => {
      const now = stage();
      if (now.kind !== "input") return;
      const { entry } = now;
      const mine = ++attempt;
      const current = () => mine === attempt && stage().kind === "loading";
      state.setState({
        stage: { kind: "loading", entry, progress: undefined },
      });

      let failure: ImportFailure;
      try {
        const result = await runner.run(entry.id, input, (progress) => {
          if (current()) {
            state.setState({ stage: { kind: "loading", entry, progress } });
          }
        });
        if (result === undefined || !current()) return;
        const lines = await inputLines(input, result);
        if (!current()) return;
        state.setState({
          stage: {
            kind: "draft",
            entry,
            draft: openDraft(result, lines, draftOptions),
          },
        });
        return;
      } catch (error) {
        failure =
          error instanceof ImportError
            ? {
                reason: error.reason,
                ...(error.line === undefined ? {} : { line: error.line }),
              }
            : {
                reason: {
                  msg: isOutdated() ? "app.updated" : "importers.error.failed",
                },
              };
      }
      if (current()) {
        state.setState({ stage: { kind: "input", entry, failure } });
      }
    },

    cancel: () => {
      const now = stage();
      if (now.kind === "loading") {
        attempt++;
        runner.cancel();
        state.setState({ stage: { kind: "input", entry: now.entry } });
      } else if (now.kind === "input") {
        close();
      }
    },

    use: () => {
      const now = stage();
      if (now.kind !== "draft") return;
      // Typing not read yet belongs to the graph being replaced.
      textSync.flush();
      const main = store.getState();
      const { draft } = now;
      const result = main.dispatch(
        replaceGraph(
          main.editor,
          draft.session.store.getState().editor,
          "import",
        ),
      );
      if (!result.ok) {
        draft.session.view.setState({ notice: result.error });
        return;
      }
      view.setState({
        manual: undefined,
        selection: undefined,
        notice: undefined,
      });
      close();
    },

    discard: () => {
      if (stage().kind === "draft") close();
    },
  };
}
