import type { ImportInput } from "./types.ts";

/** The text of a text or file input; importers that read text accept both. */
export async function readText(
  input: ImportInput,
  signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted();
  if (input.kind === "image") {
    throw new TypeError("This importer does not accept images.");
  }
  const text = input.kind === "text" ? input.text : await input.file.text();
  signal.throwIfAborted();
  return text;
}
