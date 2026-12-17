import { type Endpoint, type Remote, wrap } from "comlink";
import type { ParamValues } from "../../algorithms/types.ts";
import type { Graph } from "../../core/graph.ts";
import type { AlgorithmWorkerApi } from "../../workers/algorithm.worker.ts";
import type { RunOutcome } from "../../workers/run-algorithm.ts";

/** The part of Worker used here; replaceable in tests, which run without a browser. */
export type WorkerLike = Endpoint & Pick<Worker, "terminate">;

export interface AlgorithmRunner {
  /**
   * Runs in the worker, so the page stays responsive. Gives undefined when the run was
   * cancelled, also by starting another one. Fails when the worker or the algorithm does.
   */
  run(
    id: string,
    graph: Graph,
    params: ParamValues,
  ): Promise<RunOutcome | undefined>;
  cancel(): void;
}

const startBrowserWorker = (): WorkerLike =>
  new Worker(new URL("../../workers/algorithm.worker.ts", import.meta.url), {
    type: "module",
  });

interface Connection {
  readonly worker: WorkerLike;
  readonly api: Remote<AlgorithmWorkerApi>;
}

interface ActiveRun {
  readonly cancelled: () => void;
  readonly failed: (error: Error) => void;
}

export function createAlgorithmRunner(
  startWorker: () => WorkerLike = startBrowserWorker,
): AlgorithmRunner {
  let connection: Connection | undefined;
  // Comlink never settles a call to a terminated worker, so the runner does it.
  let active: ActiveRun | undefined;

  const connect = (): Connection => {
    const worker = startWorker();
    const opened = { worker, api: wrap<AlgorithmWorkerApi>(worker) };
    // Its script did not load or crashed. The next run tries again with a new worker.
    worker.addEventListener("error", () => {
      if (connection !== opened) return;
      worker.terminate();
      connection = undefined;
      active?.failed(new Error("The algorithm worker stopped"));
    });
    return opened;
  };

  const cancel = (): void => {
    if (active === undefined) return;
    connection?.worker.terminate();
    // Ready for the next run (spec 4.4).
    connection = connect();
    active.cancelled();
  };

  return {
    run: (id, graph, params) => {
      cancel();
      // Started by the first run, not with the page, which may never need it.
      connection ??= connect();
      const { api } = connection;
      return new Promise((resolve, reject) => {
        const run: ActiveRun = {
          cancelled: () => {
            active = undefined;
            resolve(undefined);
          },
          failed: (error) => {
            active = undefined;
            reject(error);
          },
        };
        active = run;
        api.run(id, graph, params).then(
          (outcome) => {
            if (active !== run) return;
            active = undefined;
            resolve(outcome);
          },
          (error: unknown) => {
            if (active !== run) return;
            run.failed(
              error instanceof Error ? error : new Error(String(error)),
            );
          },
        );
      });
    },
    cancel,
  };
}
