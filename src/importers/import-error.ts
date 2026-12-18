import type { I18nMessage } from "../core/i18n-key.ts";

/** The input gives no graph at all; the message says why, in the user's words (D52). */
export class ImportError extends Error {
  override readonly name = "ImportError";
  readonly reason: I18nMessage;
  /** For text input: the line the reason concerns, counted from 1. */
  readonly line: number | undefined;

  constructor(reason: I18nMessage, line?: number) {
    super(reason.msg);
    this.reason = reason;
    this.line = line;
  }
}
