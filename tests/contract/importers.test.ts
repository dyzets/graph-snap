import { expect, it } from "vitest";
import { importers } from "../../src/importers/registry.ts";
import { matrixCases } from "./cases/matrix.ts";
import { parentListCases } from "./cases/parent-list.ts";
import { textCpCases } from "./cases/text-cp.ts";
import { type ContractCases, importerContract } from "./importer.contract.ts";

// Every importer in the registry runs the contract; one without cases fails the test below.
const cases = new Map<string, ContractCases>([
  ["text-cp", textCpCases],
  ["parent-list", parentListCases],
  ["matrix", matrixCases],
]);

it("every registered importer has contract cases, and ids are unique", () => {
  const ids = importers.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.filter((id) => !cases.has(id))).toEqual([]);
});

for (const entry of importers) {
  const own = cases.get(entry.id);
  if (own !== undefined) importerContract(entry, own);
}
