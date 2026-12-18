import { describe, expect, it, vi } from "vitest";
import { ImportError } from "../../../src/importers/import-error.ts";
import { textCpImporter } from "../../../src/importers/text-cp.ts";
import type {
  GraphImporter,
  ImporterEntry,
  ImportInput,
  ImportResult,
} from "../../../src/importers/types.ts";
import { createImporterJobs } from "../../../src/workers/run-importer.ts";
import { buildGraph } from "../../support/build-graph.ts";

const RESULT: ImportResult = { graph: buildGraph({ n: 1 }), warnings: [] };
const TEXT: ImportInput = { kind: "text", text: "2 1\n1 2" };

const entryOf = (
  importer: GraphImporter,
  get = () => Promise.resolve(importer),
): ImporterEntry => ({
  id: importer.id,
  name: importer.name,
  accepts: importer.accepts,
  get,
});

/** Settles only once its signal is aborted, as a long import that listens would. */
const waiting: GraphImporter = {
  id: "waiting",
  name: "importers.textCp.name",
  accepts: ["text"],
  import: (_input, signal) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      });
    }),
};

describe("importer jobs", () => {
  it("runs the registered importer with that id", async () => {
    const jobs = createImporterJobs();
    expect(await jobs.run(0, "text-cp", TEXT)).toEqual(
      await textCpImporter.import(TEXT, new AbortController().signal),
    );
  });

  it("rejects an unknown importer", async () => {
    await expect(createImporterJobs().run(0, "nope", TEXT)).rejects.toThrow(
      "nope",
    );
  });

  it("passes progress and an ImportError on unchanged", async () => {
    const progress: number[] = [];
    const reporting: GraphImporter = {
      ...waiting,
      id: "reporting",
      import: (_input, _signal, onProgress) => {
        onProgress?.(0.5);
        return Promise.reject(new ImportError({ msg: "x" }, 2));
      },
    };
    const error: unknown = await createImporterJobs([entryOf(reporting)])
      .run(0, "reporting", TEXT, (f) => progress.push(f))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImportError);
    expect(progress).toEqual([0.5]);
  });

  it("cancel aborts that job only", async () => {
    const jobs = createImporterJobs([entryOf(waiting)]);
    const first = jobs.run(1, "waiting", TEXT);
    const second = jobs.run(2, "waiting", TEXT);
    jobs.cancel(1);
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    jobs.cancel(2);
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    // Ended jobs are forgotten: cancelling again does nothing.
    jobs.cancel(1);
  });

  it("a cancel while the importer loads stops before it imports", async () => {
    let loaded!: () => void;
    const importSpy = vi.fn(() => Promise.resolve(RESULT));
    const lazy = entryOf(
      { ...waiting, import: importSpy },
      () =>
        new Promise<GraphImporter>((resolve) => {
          loaded = () => {
            resolve({ ...waiting, import: importSpy });
          };
        }),
    );
    const jobs = createImporterJobs([lazy]);
    const run = jobs.run(0, "waiting", TEXT);
    jobs.cancel(0);
    loaded();
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(importSpy).not.toHaveBeenCalled();
  });
});
