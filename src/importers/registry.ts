import { matrixImporter } from "./matrix.ts";
import { parentListImporter } from "./parent-list.ts";
import { textCpImporter } from "./text-cp.ts";
import type { GraphImporter, ImporterEntry } from "./types.ts";

/** For an importer light enough to ship in the main bundle. */
const eager = (importer: GraphImporter): ImporterEntry => ({
  id: importer.id,
  name: importer.name,
  accepts: importer.accepts,
  get: () => Promise.resolve(importer),
});

/**
 * In the order of the "Import from…" menu, which is built from this list alone.
 * Adding an importer takes one entry here; a heavy one is written out with
 * `get: () => import("./x.ts").then((m) => m.xImporter)` so it loads only when picked.
 */
export const importers: readonly ImporterEntry[] = [
  eager(textCpImporter),
  eager(parentListImporter),
  eager(matrixImporter),
];
