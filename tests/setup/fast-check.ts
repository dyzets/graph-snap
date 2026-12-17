import * as fc from "fast-check";

// One place sets the run count so no test can quietly lower it (spec 8.2, D10):
// 500 per property on every PR, FC_RUNS=10000 in the nightly job.
const DEFAULT_RUNS = 500;

function runsFromEnv(raw: unknown): number {
  if (raw === undefined || raw === "") return DEFAULT_RUNS;
  const runs = Number(raw);
  if (!Number.isInteger(runs) || runs < DEFAULT_RUNS) {
    throw new Error(
      `FC_RUNS must be an integer of at least ${String(DEFAULT_RUNS)}, got ${JSON.stringify(raw)}`,
    );
  }
  return runs;
}

// Vitest maps import.meta.env onto the process environment, which spares us @types/node.
const rawRuns: unknown = import.meta.env["FC_RUNS"];
fc.configureGlobal({ numRuns: runsFromEnv(rawRuns) });
