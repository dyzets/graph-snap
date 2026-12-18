import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateGraph } from "../../src/core/validate-graph.ts";
import { ImportError } from "../../src/importers/import-error.ts";
import type {
  GraphImporter,
  ImporterEntry,
  ImportInput,
  ImportResult,
} from "../../src/importers/types.ts";
import { messageProblem } from "../support/algorithm-run.ts";

// The contract every importer in the registry meets (spec 8.2, D52). Each importer brings
// its own inputs; the checks are the same for all, including the image importer to come.

export interface ContractCases {
  /** Inputs that give a graph; together they should reach every kind of warning. */
  readonly valid: readonly ImportInput[];
  /** Inputs that give no graph, so import rejects with ImportError. */
  readonly invalid: readonly ImportInput[];
  /** Any input of an accepted kind, mostly nonsense: it may only fail by ImportError. */
  readonly anyInput: fc.Arbitrary<ImportInput>;
}

const textOf = async (input: ImportInput): Promise<string | undefined> =>
  input.kind === "text"
    ? input.text
    : input.kind === "file"
      ? input.file.text()
      : undefined;

/** Why a result breaks the contract, or an empty list. */
async function resultProblems(
  input: ImportInput,
  { graph, layout, confidence, warnings }: ImportResult,
): Promise<string[]> {
  const problems = validateGraph(graph).map(
    (problem) => `invalid graph: ${JSON.stringify(problem)}`,
  );

  for (const [node, pos] of layout ?? []) {
    if (!graph.nodes.has(node))
      problems.push(`layout has unknown node ${String(node)}`);
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
      problems.push(`layout of node ${String(node)} is not finite`);
    }
  }

  const fractions = [
    ...[...(confidence?.nodes ?? [])].map(([id, c]) => ({
      known: graph.nodes.has(id),
      id,
      c,
    })),
    ...[...(confidence?.edges ?? [])].map(([id, c]) => ({
      known: graph.edges.has(id),
      id,
      c,
    })),
  ];
  for (const { known, id, c } of fractions) {
    if (!known) problems.push(`confidence for unknown id ${String(id)}`);
    if (!(c >= 0 && c <= 1))
      problems.push(`confidence ${String(c)} is outside 0..1`);
  }

  const text = await textOf(input);
  const lineCount = text?.split(/\r\n|\r|\n/).length;
  for (const warning of warnings) {
    const message = messageProblem(warning);
    if (message !== null) problems.push(message);
    const { node, edge, line } = warning.target ?? {};
    if (node !== undefined && !graph.nodes.has(node)) {
      problems.push(`${warning.msg} targets unknown node ${String(node)}`);
    }
    if (edge !== undefined && !graph.edges.has(edge)) {
      problems.push(`${warning.msg} targets unknown edge ${String(edge)}`);
    }
    if (
      line !== undefined &&
      (lineCount === undefined ||
        !Number.isInteger(line) ||
        line < 1 ||
        line > lineCount)
    ) {
      problems.push(
        `${warning.msg} targets line ${String(line)} of ${String(lineCount)}`,
      );
    }
  }
  return problems;
}

async function importerProblems(
  importer: GraphImporter,
  input: ImportInput,
): Promise<string[]> {
  const progress: number[] = [];
  let result: ImportResult;
  try {
    result = await importer.import(input, new AbortController().signal, (f) =>
      progress.push(f),
    );
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    const problem = messageProblem(error.reason);
    return problem === null ? [] : [problem];
  }
  const problems = await resultProblems(input, result);
  if (
    progress.some((f, i) => !(f >= 0 && f <= 1) || f < (progress[i - 1] ?? 0))
  ) {
    problems.push(`progress is not rising within 0..1: ${progress.join()}`);
  }
  return problems;
}

export function importerContract(
  entry: ImporterEntry,
  cases: ContractCases,
): void {
  describe(`importer contract: ${entry.id}`, () => {
    const load = async () => {
      const importer = await entry.get();
      await importer.load?.();
      return importer;
    };

    it("matches its registry entry and has a translated name", async () => {
      const importer = await entry.get();
      expect(importer.id).toBe(entry.id);
      expect(importer.name).toBe(entry.name);
      expect([...importer.accepts]).toEqual([...entry.accepts]);
      expect(messageProblem({ msg: entry.name })).toBeNull();
    });

    it("is only given inputs of a kind it accepts", () => {
      expect(cases.valid.length).toBeGreaterThan(0);
      expect(cases.invalid.length).toBeGreaterThan(0);
      for (const { kind } of [...cases.valid, ...cases.invalid]) {
        expect(entry.accepts).toContain(kind);
      }
    });

    it("gives a valid graph, and warnings with known messages and targets", async () => {
      const importer = await load();
      for (const input of cases.valid) {
        const result = await importer.import(
          input,
          new AbortController().signal,
        );
        expect(await resultProblems(input, result)).toEqual([]);
      }
    });

    it("rejects input that gives no graph with a translated ImportError", async () => {
      const importer = await load();
      for (const input of cases.invalid) {
        const error: unknown = await importer
          .import(input, new AbortController().signal)
          .then(
            () => undefined,
            (e: unknown) => e,
          );
        expect(error).toBeInstanceOf(ImportError);
        if (error instanceof ImportError) {
          expect(messageProblem(error.reason)).toBeNull();
        }
      }
    });

    it("rejects with AbortError once cancelled", async () => {
      const importer = await load();
      for (const input of [...cases.valid, ...cases.invalid]) {
        const controller = new AbortController();
        controller.abort();
        await expect(
          importer.import(input, controller.signal),
        ).rejects.toMatchObject({
          name: "AbortError",
        });
      }
    });

    it("fails on any input only by ImportError, and otherwise keeps the contract", async () => {
      const importer = await load();
      await fc.assert(
        fc.property(cases.anyInput, async (input) => {
          expect(entry.accepts).toContain(input.kind);
          expect(await importerProblems(importer, input)).toEqual([]);
        }),
      );
    });
  });
}
