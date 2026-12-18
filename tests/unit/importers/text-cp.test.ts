import { describe, expect, it } from "vitest";
import { MAX_EDGES } from "../../../src/core/limits.ts";
import { ImportError } from "../../../src/importers/import-error.ts";
import { textCpImporter } from "../../../src/importers/text-cp.ts";

const run = (text: string) =>
  textCpImporter.import({ kind: "text", text }, new AbortController().signal);

const failure = async (text: string) => {
  const error: unknown = await run(text).then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof ImportError))
    throw new Error(`no ImportError for ${text}`);
  return { ...error.reason, line: error.line };
};

describe("text-cp importer", () => {
  it("reads the text as the text box does, undirected and without positions", async () => {
    const { graph, layout, warnings } = await run("3 2\n1 2\n2 3 ");
    expect(graph.directed).toBe(false);
    expect(graph.indexBase).toBe(1);
    expect(graph.nodes.size).toBe(3);
    expect([...graph.edges.values()].map(({ u, v }) => [u, v])).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(layout).toBeUndefined();
    expect(warnings).toEqual([]);
  });

  it("turns every problem of a line into a warning on that line", async () => {
    const { graph, warnings } = await run("3 3\n1 2\nx y\n2 3 4 5");
    expect(graph.edges.size).toBe(1);
    expect(warnings).toEqual([
      {
        msg: "textCp.warning.missingEdges",
        args: { expected: 3, actual: 1 },
        target: { line: 1 },
      },
      {
        msg: "textCp.error.notANumber",
        args: { token: "x" },
        target: { line: 3 },
      },
      {
        msg: "textCp.error.tooManyColumns",
        args: { actual: 4 },
        target: { line: 4 },
      },
    ]);
  });

  it("reads a file the same as its text", async () => {
    const text = "0 1 5\n1 2 7";
    const fromFile = await textCpImporter.import(
      { kind: "file", file: new File([text], "g.txt") },
      new AbortController().signal,
    );
    expect(fromFile).toEqual(await run(text));
  });

  it("rejects text over the size limit with the line that crosses it", async () => {
    expect(await failure("1 2\n2 2500\nx y")).toEqual({
      msg: "textCp.error.tooManyNodes",
      args: { count: 2500, max: 2000 },
      line: 2,
    });
    const edges = Array.from({ length: MAX_EDGES + 1 }, () => "1 2").join("\n");
    expect(await failure(edges)).toMatchObject({
      msg: "textCp.error.tooManyEdges",
      line: MAX_EDGES + 1,
    });
  });

  it("rejects text without a node, naming the first bad line when there is one", async () => {
    expect(await failure("")).toEqual({
      msg: "importers.error.empty",
      line: undefined,
    });
    expect(await failure("# just a note\n\n")).toEqual({
      msg: "importers.error.empty",
      line: undefined,
    });
    expect(await failure("\nx y\n1.5 2")).toEqual({
      msg: "importers.error.noValidLine",
      line: 2,
    });
  });
});
