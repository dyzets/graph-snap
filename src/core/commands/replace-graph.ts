import type { EditorState } from "../graph.ts";
import type { I18nKey } from "../i18n-key.ts";
import type { Command, CommandOrigin } from "./command.ts";

/** The text box contents before and after a text edit, so undo restores it verbatim (D18). */
export interface TextChange {
  readonly before: string;
  readonly after: string;
}

/** The store reads before, after and text when it merges consecutive text edits (D18). */
export interface ReplaceGraphCommand extends Command {
  readonly before: EditorState;
  readonly after: EditorState;
  readonly text?: TextChange;
  invert(): ReplaceGraphCommand;
}

const LABELS: Record<CommandOrigin, I18nKey> = {
  text: "command.editText",
  import: "command.import",
  link: "command.openLink",
  canvas: "command.replaceGraph",
  toolbar: "command.replaceGraph",
};

/** Text edits, imports and opened links: swaps the whole state. */
export function replaceGraph(
  before: EditorState,
  after: EditorState,
  origin: CommandOrigin,
  text?: TextChange,
): ReplaceGraphCommand {
  const meta = { label: LABELS[origin], origin, affects: "structure" } as const;
  const backText =
    text === undefined
      ? {}
      : { text: { before: text.after, after: text.before } };
  const fwd: ReplaceGraphCommand = {
    ...meta,
    before,
    after,
    ...(text === undefined ? {} : { text }),
    apply: () => after,
    invert: () => back,
  };
  const back: ReplaceGraphCommand = {
    ...meta,
    before: after,
    after: before,
    ...backText,
    apply: () => before,
    invert: () => fwd,
  };
  return fwd;
}

export interface TextEditCommand extends ReplaceGraphCommand {
  readonly text: TextChange;
}

/** A ReplaceGraph that came from typing and knows its text. */
export function isTextEdit(command: Command): command is TextEditCommand {
  return (
    command.origin === "text" && "text" in command && command.text !== undefined
  );
}
