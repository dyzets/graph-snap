import { expose } from "comlink";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImportError } from "../../../src/importers/import-error.ts";
import { importers } from "../../../src/importers/registry.ts";
import { textCpImporter } from "../../../src/importers/text-cp.ts";
import type {
  GraphImporter,
  ImporterEntry,
  ImportInput,
  ImportResult,
} from "../../../src/importers/types.ts";
import {
  createImporterRunner,
  type WorkerLike,
} from "../../../src/ui/import/importer-runner.ts";
import { createImporterJobs } from "../../../src/workers/run-importer.ts";
import { buildGraph } from "../../support/build-graph.ts";

const GRACE_MS = 30;
const RESULT: ImportResult = { graph: buildGraph({ n: 1 }), warnings: [] };
const TEXT: ImportInput = { kind: "text", text: "3 2\n1 2\n2 3" };

const fake = (id: string, run: GraphImporter["import"]): ImporterEntry => {
  const importer: GraphImporter = {
    id,
    name: "importers.textCp.name",
    accepts: ["text"],
    import: run,
  };
  return { ...importer, get: () => Promise.resolve(importer) };
};

// Released by the test; until then the stuck importer ignores its signal.
let release: () => void = () => undefined;

const entries: readonly ImporterEntry[] = [
  ...importers,
  fake(
    "listens",
    (_input, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
  ),
  fake(
    "stuck",
    () =>
      new Promise((resolve) => {
        release = () => {
          resolve(RESULT);
        };
      }),
  ),
  fake("reports", (_input, _signal, onProgress) => {
    onProgress?.(0.25);
    onProgress?.(1);
    return Promise.resolve(RESULT);
  }),
  fake("refuses", () =>
    Promise.reject(new ImportError({ msg: "a.b", args: { n: 3 } }, 4)),
  ),
  fake("breaks", () => Promise.reject(new Error("boom"))),
];

interface FakeWorker {
  readonly port: MessagePort;
  terminated: boolean;
}

const started: FakeWorker[] = [];
afterEach(() => {
  release();
  for (const { port } of started.splice(0)) port.close();
});

/** Real messages through a channel, with the worker's own code at the other end. */
function startFakeWorker(): WorkerLike {
  const { port1, port2 } = new MessageChannel();
  const worker: FakeWorker = { port: port1, terminated: false };
  started.push(worker);
  expose(createImporterJobs(entries), port2);
  return Object.assign(port1, {
    terminate: () => {
      worker.terminated = true;
      port1.close();
    },
  });
}

const terminated = () => started.map((worker) => worker.terminated);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const newRunner = () => createImporterRunner(startFakeWorker, GRACE_MS);

describe("importer runner", () => {
  it("starts no worker before the first import, and keeps it for the next", async () => {
    const runner = newRunner();
    expect(started.length).toBe(0);
    expect(await runner.run("text-cp", TEXT)).toEqual(
      await textCpImporter.import(TEXT, new AbortController().signal),
    );
    expect(await runner.run("reports", TEXT)).toEqual(RESULT);
    expect(terminated()).toEqual([false]);
  });

  it("passes on progress", async () => {
    const progress: number[] = [];
    await newRunner().run("reports", TEXT, (f) => progress.push(f));
    await vi.waitFor(() => {
      expect(progress).toEqual([0.25, 1]);
    });
  });

  it("an ImportError arrives whole; other errors keep their message", async () => {
    const runner = newRunner();
    const error: unknown = await runner
      .run("refuses", TEXT)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImportError);
    if (error instanceof ImportError) {
      expect(error.reason).toEqual({ msg: "a.b", args: { n: 3 } });
      expect(error.line).toBe(4);
    }
    await expect(runner.run("breaks", TEXT)).rejects.toThrow("boom");
    expect(await runner.run("reports", TEXT)).toEqual(RESULT);
    expect(started.length).toBe(1);
  });

  it("cancel settles at once; a job that stops in time keeps its worker", async () => {
    const runner = newRunner();
    const run = runner.run("listens", TEXT);
    runner.cancel();
    expect(await run).toBeUndefined();
    await pause(GRACE_MS * 2);
    expect(terminated()).toEqual([false]);
    expect(await runner.run("reports", TEXT)).toEqual(RESULT);
    expect(started.length).toBe(1);
  });

  it("a job that ignores the cancel loses its worker after the grace time", async () => {
    const runner = newRunner();
    const run = runner.run("stuck", TEXT);
    runner.cancel();
    expect(await run).toBeUndefined();
    expect(terminated()).toEqual([false]);
    await vi.waitFor(() => {
      expect(terminated()).toEqual([true]);
    });
    expect(await runner.run("reports", TEXT)).toEqual(RESULT);
    expect(terminated()).toEqual([true, false]);
  });

  it("a new import does not wait for a stuck one, nor end with it", async () => {
    const runner = newRunner();
    const first = runner.run("stuck", TEXT);
    const second = runner.run("reports", TEXT);
    expect(await first).toBeUndefined();
    expect(await second).toEqual(RESULT);
    await vi.waitFor(() => {
      expect(terminated()).toEqual([true, false]);
    });
    expect(await runner.run("text-cp", TEXT)).toBeDefined();
    expect(started.length).toBe(2);
  });

  it("a worker left by a new import ends once its cancelled job stops", async () => {
    const runner = newRunner();
    const first = runner.run("listens", TEXT);
    const second = runner.run("reports", TEXT);
    expect(await first).toBeUndefined();
    expect(await second).toEqual(RESULT);
    await vi.waitFor(() => {
      expect(terminated()).toEqual([true, false]);
    });
  });

  it("cancel without an import does nothing", async () => {
    const runner = newRunner();
    runner.cancel();
    expect(started.length).toBe(0);
    await runner.run("reports", TEXT);
    runner.cancel();
    await pause(GRACE_MS * 2);
    expect(terminated()).toEqual([false]);
  });

  it("fails when the worker does, and starts a new one for the next import", async () => {
    const runner = newRunner();
    const run = runner.run("stuck", TEXT);
    started[0]?.port.dispatchEvent(new Event("error"));
    await expect(run).rejects.toThrow("worker");
    expect(terminated()).toEqual([true]);
    expect(await runner.run("reports", TEXT)).toEqual(RESULT);
    expect(started.length).toBe(2);
  });
});
