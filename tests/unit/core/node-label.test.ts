import { expect, it } from "vitest";
import { nodeLabel } from "../../../src/core/node-label.ts";

it("labels nodes by the chosen numbering, unless the user set a label", () => {
  expect(nodeLabel({ indexBase: 0 }, { id: 3 })).toBe("3");
  expect(nodeLabel({ indexBase: 1 }, { id: 3 })).toBe("4");
  expect(nodeLabel({ indexBase: 1 }, { id: 3, label: "S" })).toBe("S");
});
