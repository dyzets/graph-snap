import { expose } from "comlink";
import { afterEach, describe, expect, it } from "vitest";
import {
  createAlgorithmRunner,
  type WorkerLike,
} from "../../../src/ui/player/algorithm-runner.ts";
import { runAlgorithm } from "../../../src/workers/run-algorithm.ts";
import { buildGraph } from "../../support/build-graph.ts";

const GRAPH = buildGraph({
  n: 3,
  edges: [
    [0, 1],
    [1, 2],
  ],
});

interface FakeWorker {
  readonly port: MessagePort;
  terminated: boolean;
}

const started: FakeWorker[] = [];
afterEach(() => {
  for (const { port } of started.splice(0)) port.close();
});

/** Real messages through a channel, with the worker's own code at the other end. */
function startFakeWorker(): WorkerLike {
  const { port1, port2 } = new MessageChannel();
  const fake: FakeWorker = { port: port1, terminated: false };
  started.push(fake);
  expose({ run: runAlgorithm }, port2);
  return Object.assign(port1, {
    terminate: () => {
      fake.terminated = true;
      port1.close();
    },
  });
}

const terminated = () => started.map((worker) => worker.terminated);

describe("algorithm runner", () => {
  it("starts no worker before the first run, and keeps it for the next", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    expect(started.length).toBe(0);
    const first = await runner.run("bfs", GRAPH, { source: 0 });
    const second = await runner.run("bfs", GRAPH, { source: 2 });
    expect(first?.result.dist).toEqual([0, 1, 2]);
    expect(second?.result.dist).toEqual([2, 1, 0]);
    expect(terminated()).toEqual([false]);
  });

  it("gives exactly what a run without a worker gives", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    expect(await runner.run("bfs", GRAPH, { source: 1 })).toStrictEqual(
      runAlgorithm("bfs", GRAPH, { source: 1 }),
    );
  });

  it("cancel ends the run and its worker, and the next run works", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    const run = runner.run("bfs", GRAPH, { source: 0 });
    runner.cancel();
    expect(await run).toBeUndefined();
    expect(terminated()).toEqual([true, false]);
    const next = await runner.run("bfs", GRAPH, { source: 2 });
    expect(next?.result.dist).toEqual([2, 1, 0]);
    expect(started.length).toBe(2);
  });

  it("cancel without a run does nothing", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    runner.cancel();
    expect(started.length).toBe(0);
    await runner.run("bfs", GRAPH, { source: 0 });
    runner.cancel();
    expect(terminated()).toEqual([false]);
  });

  it("a new run cancels the one before it", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    const first = runner.run("bfs", GRAPH, { source: 0 });
    const second = runner.run("bfs", GRAPH, { source: 2 });
    expect(await first).toBeUndefined();
    expect((await second)?.result.dist).toEqual([2, 1, 0]);
  });

  it("passes on an error of the algorithm, and the worker stays usable", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    await expect(runner.run("nope", GRAPH, {})).rejects.toThrow("nope");
    expect(await runner.run("bfs", GRAPH, { source: 0 })).toBeDefined();
    expect(started.length).toBe(1);
  });

  it("fails when the worker does, and starts a new one for the next run", async () => {
    const runner = createAlgorithmRunner(startFakeWorker);
    const run = runner.run("bfs", GRAPH, { source: 0 });
    started[0]?.port.dispatchEvent(new Event("error"));
    await expect(run).rejects.toThrow("worker");
    expect(terminated()).toEqual([true]);
    expect(await runner.run("bfs", GRAPH, { source: 0 })).toBeDefined();
    expect(started.length).toBe(2);
  });
});
