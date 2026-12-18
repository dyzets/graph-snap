import { parseCpText } from "../core/text-cp/index.ts";
import { ImportError } from "./import-error.ts";
import { readText } from "./read-text.ts";
import type { GraphImporter } from "./types.ts";

const LIMIT_ERRORS: ReadonlySet<string> = new Set([
  "textCp.error.tooManyNodes",
  "textCp.error.tooManyEdges",
]);

/**
 * The "Import from…" form of the text box: the same parser (D26), with no overrides, since
 * ConfirmImport shows what was detected before the graph is used.
 */
export const textCpImporter: GraphImporter = {
  id: "text-cp",
  name: "importers.textCp.name",
  accepts: ["text", "file"],

  async import(input, signal) {
    const text = await readText(input, signal);
    const { graph, diagnostics } = parseCpText(text);

    if (graph === undefined) {
      // Over the size limit (D32). Unreadable lines may come after it, so find it by name.
      const reason = diagnostics.find(({ msg }) => LIMIT_ERRORS.has(msg));
      if (reason === undefined)
        throw new Error("No reason for a missing graph.");
      const { msg, args, line } = reason;
      throw new ImportError(args === undefined ? { msg } : { msg, args }, line);
    }
    if (graph.nodes.size === 0) {
      const first = diagnostics[0];
      throw first === undefined
        ? new ImportError({ msg: "importers.error.empty" })
        : new ImportError({ msg: "importers.error.noValidLine" }, first.line);
    }

    return {
      graph,
      warnings: diagnostics.map(({ msg, args, line }) => ({
        msg,
        ...(args === undefined ? {} : { args }),
        target: { line },
      })),
    };
  },
};
