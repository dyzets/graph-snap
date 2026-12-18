import { importers } from "../importers/registry.ts";
import type {
  ImporterEntry,
  ImportInput,
  ImportResult,
} from "../importers/types.ts";

/** The importer worker as the page sees it (spec 7.4, D23). */
export interface ImporterWorkerApi {
  /** `onProgress` arrives wrapped in Comlink.proxy. */
  run(
    jobId: number,
    importerId: string,
    input: ImportInput,
    onProgress?: (fraction: number) => void,
  ): Promise<ImportResult>;
  /** Aborts that job's signal; does nothing for a job that has ended. */
  cancel(jobId: number): void;
}

/**
 * The worker holds the AbortControllers, since a signal cannot be posted (D23). Kept apart
 * from the worker file so it runs in Node tests.
 */
export function createImporterJobs(
  entries: readonly ImporterEntry[] = importers,
): ImporterWorkerApi {
  const jobs = new Map<number, AbortController>();

  return {
    async run(jobId, importerId, input, onProgress) {
      const controller = new AbortController();
      jobs.set(jobId, controller);
      const { signal } = controller;
      try {
        const entry = entries.find(({ id }) => id === importerId);
        if (entry === undefined) {
          throw new Error(`Unknown importer: ${importerId}`);
        }
        // Loading may take long (a model): a cancel during it must still count.
        const importer = await entry.get();
        signal.throwIfAborted();
        await importer.load?.();
        signal.throwIfAborted();
        return await importer.import(input, signal, onProgress);
      } finally {
        jobs.delete(jobId);
      }
    },
    cancel(jobId) {
      jobs.get(jobId)?.abort();
    },
  };
}
