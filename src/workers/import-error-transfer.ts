import { transferHandlers } from "comlink";
import type { I18nMessage } from "../core/i18n-key.ts";
import { ImportError } from "../importers/import-error.ts";

// Comlink sends a thrown Error as a plain one with only message, name and stack, so an
// ImportError would reach the page without its message key and line (D52). Both sides of
// the importer worker wrap Comlink's own "throw" handler to carry them across.

interface SentImportError {
  readonly importError: {
    readonly reason: I18nMessage;
    readonly line?: number;
  };
}

const isRecord = (x: unknown): x is Readonly<Record<string, unknown>> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const isArgs = (x: unknown): x is I18nMessage["args"] =>
  isRecord(x) &&
  Object.values(x).every((v) => typeof v === "string" || typeof v === "number");

function readSent(data: unknown): ImportError | undefined {
  if (!isRecord(data) || !isRecord(data["importError"])) return undefined;
  const { reason, line } = data["importError"];
  if (!isRecord(reason) || typeof reason["msg"] !== "string") return undefined;
  const { msg, args } = reason;
  if (args !== undefined && !isArgs(args)) return undefined;
  return new ImportError(
    args === undefined ? { msg } : { msg, args },
    typeof line === "number" ? line : undefined,
  );
}

let installed = false;

/** Call once on each side, before the first message. Calling again does nothing. */
export function installImportErrorTransfer(): void {
  if (installed) return;
  const base = transferHandlers.get("throw");
  if (base === undefined) throw new Error("Comlink has no throw handler");
  installed = true;

  transferHandlers.set("throw", {
    canHandle: (value): value is unknown => base.canHandle(value),
    serialize(thrown) {
      const value = isRecord(thrown) ? thrown["value"] : undefined;
      if (!(value instanceof ImportError)) return base.serialize(thrown);
      const sent: SentImportError = {
        importError: {
          reason: value.reason,
          ...(value.line === undefined ? {} : { line: value.line }),
        },
      };
      return [sent, []];
    },
    deserialize(data) {
      const error = readSent(data);
      if (error !== undefined) throw error;
      return base.deserialize(data);
    },
  });
}
