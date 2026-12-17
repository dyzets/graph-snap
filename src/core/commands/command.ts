import type { EditorState } from "../graph.ts";
import type { I18nKey } from "../i18n-key.ts";

export type CommandOrigin = "text" | "canvas" | "import" | "link" | "toolbar";

/** Decides side effects: only "structure" regenerates the text box and stops the player. */
export type CommandAffects = "structure" | "layout" | "style";

/** Spec 6.3. Created from the state it will change, so invert() never reads later state. */
export interface Command {
  readonly label: I18nKey;
  readonly origin: CommandOrigin;
  readonly affects: CommandAffects;
  apply(s: EditorState): EditorState;
  invert(): Command;
}

export interface CommandMeta {
  readonly label: I18nKey;
  readonly origin: CommandOrigin;
  readonly affects: CommandAffects;
}

/** Builds a command and its inverse, each one the other's invert(). */
export function commandPair(
  meta: CommandMeta,
  forward: (s: EditorState) => EditorState,
  backward: (s: EditorState) => EditorState,
): Command {
  const fwd: Command = { ...meta, apply: forward, invert: () => back };
  const back: Command = { ...meta, apply: backward, invert: () => fwd };
  return fwd;
}
