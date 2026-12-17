import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

// Guards the harness itself: if the global run count stops applying, every property
// test would silently check fewer cases.
describe("fast-check setup", () => {
  it("runs each property the configured number of times, at least 500", async () => {
    let runs = 0;
    await fc.assert(
      fc.property(fc.integer(), () => {
        runs++;
      }),
    );
    expect(runs).toBe(fc.readConfigureGlobal().numRuns);
    expect(runs).toBeGreaterThanOrEqual(500);
  });
});
