import { type Endpoint, proxy, type Remote, wrap } from "comlink";
import type { ImportInput, ImportResult } from "../../importers/types.ts";
import { installImportErrorTransfer } from "../../workers/import-error-transfer.ts";
import type { ImporterWorkerApi } from "../../workers/run-importer.ts";

/** The part of Worker used here; replaceable in tests, which run without a browser. */
export type WorkerLike = Endpoint & Pick<Worker, "terminate">;

/** How long a cancelled job may take to stop before its worker is ended (D23). */
export const CANCEL_GRACE_MS = 1_000;

export interface ImporterRunner {
  /**
   * Imports in the worker. Gives undefined when cancelled, also by starting another
   * import. Rejects with ImportError when the input gives no graph (D52).
   */
  run(
    importerId: string,
    input: ImportInput,
    onProgress?: (fraction: number) => void,
  ): Promise<ImportResult | undefined>;
  cancel(): void;
}

const startBrowserWorker = (): WorkerLike =>
  new Worker(new URL("../../workers/importer.worker.ts", import.meta.url), {
    type: "module",
  });

interface Connection {
  readonly worker: WorkerLike;
  readonly api: Remote<ImporterWorkerApi>;
  /** Jobs the worker has not answered yet, cancelled ones included. */
  readonly unsettled: Set<number>;
  /** No longer used for new jobs: ended once its last job settles. */
  retired: boolean;
  ended: boolean;
}

interface ActiveJob {
  readonly id: number;
  readonly connection: Connection;
  readonly cancelled: () => void;
  readonly failed: (error: Error) => void;
}

export function createImporterRunner(
  startWorker: () => WorkerLike = startBrowserWorker,
  graceMs = CANCEL_GRACE_MS,
): ImporterRunner {
  installImportErrorTransfer();
  let connection: Connection | undefined;
  // Comlink never settles a call to a terminated worker, so the runner does it.
  let active: ActiveJob | undefined;
  let nextJobId = 0;

  const end = (ended: Connection): void => {
    if (ended.ended) return;
    ended.ended = true;
    ended.retired = true;
    ended.worker.terminate();
    if (connection === ended) connection = undefined;
    if (active?.connection === ended) {
      active.failed(new Error("The importer worker stopped"));
    }
  };

  const connect = (): Connection => {
    const worker = startWorker();
    const opened: Connection = {
      worker,
      api: wrap<ImporterWorkerApi>(worker),
      unsettled: new Set(),
      retired: false,
      ended: false,
    };
    // Its script did not load or crashed. The next import starts a new worker.
    worker.addEventListener("error", () => {
      end(opened);
    });
    return opened;
  };

  const cancel = (): void => {
    if (active === undefined) return;
    const { id, connection: on } = active;
    active.cancelled();
    // The worker may be gone already; nothing waits for this answer.
    on.api.cancel(id).catch(() => undefined);
    setTimeout(() => {
      // A job that ignores its signal (a stuck model) costs only its worker.
      if (on.unsettled.has(id)) end(on);
    }, graceMs);
  };

  return {
    run: (importerId, input, onProgress) => {
      cancel();
      // A cancelled job still running must not hold up this one, nor end with it.
      if (connection !== undefined && connection.unsettled.size > 0) {
        connection.retired = true;
        connection = undefined;
      }
      // Started by the first import, not with the page, which may never need it.
      connection ??= connect();
      const on = connection;
      const id = nextJobId++;

      return new Promise((resolve, reject) => {
        const job: ActiveJob = {
          id,
          connection: on,
          cancelled: () => {
            active = undefined;
            resolve(undefined);
          },
          failed: (error) => {
            active = undefined;
            reject(error);
          },
        };
        active = job;
        on.unsettled.add(id);

        const settle = (): boolean => {
          on.unsettled.delete(id);
          if (on.retired && on.unsettled.size === 0) end(on);
          return active === job;
        };
        on.api
          .run(
            id,
            importerId,
            input,
            onProgress === undefined ? undefined : proxy(onProgress),
          )
          .then(
            (result) => {
              if (!settle()) return;
              active = undefined;
              resolve(result);
            },
            (error: unknown) => {
              if (!settle()) return;
              job.failed(
                error instanceof Error ? error : new Error(String(error)),
              );
            },
          );
      });
    },
    cancel,
  };
}
