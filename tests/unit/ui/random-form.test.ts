import { describe, expect, it } from "vitest";
import {
  DEFAULT_FIELDS,
  type RandomFields,
  readRandomForm,
} from "../../../src/ui/input/random-form.ts";

const read = (changes: Partial<RandomFields> = {}) =>
  readRandomForm({
    ...DEFAULT_FIELDS,
    indexBase: 1,
    weighted: true,
    ...changes,
  });

describe("the random graph form (D68)", () => {
  it("starts with numbers that fit", () => {
    expect(read().options).toEqual({
      nodes: 8,
      edges: 12,
      components: 1,
      indexBase: 1,
      weights: { min: 1, max: 20 },
    });
    expect(read({ weighted: false }).options?.weights).toBeUndefined();
  });

  it("moves the edges into the range of the other fields", () => {
    expect(read({ nodes: "20" }).edges).toBe("19");
    expect(read({ nodes: "4" }).edges).toBe("6");
    expect(read({ nodes: "4", components: "3" }).edges).toBe("1");
  });

  it("leaves edges as typed and says when they do not fit", () => {
    const form = read({ edges: "99", edgesTyped: true });
    expect(form.edges).toBe("99");
    expect([...form.invalid]).toEqual(["edges"]);
    expect(form.ranges.edges).toEqual({ min: 7, max: 28 });
    expect(form.options).toBeUndefined();
  });

  it("gives a tree, or a forest, its number of edges", () => {
    expect(read({ tree: true }).options?.edges).toBe(7);
    expect(read({ tree: true, components: "3" }).options?.edges).toBe(5);
  });

  it.each([
    [{ nodes: "" }, "nodes"],
    [{ nodes: "0" }, "nodes"],
    [{ nodes: "2001" }, "nodes"],
    [{ nodes: "2.5" }, "nodes"],
    [{ components: "9" }, "components"],
    [{ edges: "", edgesTyped: true }, "edges"],
    [{ minWeight: "1.5" }, "minWeight"],
    [{ minWeight: "5", maxWeight: "4" }, "maxWeight"],
  ] as const)("refuses %o", (changes, field) => {
    const form = read(changes);
    expect([...form.invalid]).toEqual([field]);
    expect(form.options).toBeUndefined();
  });

  it("ignores the weights of an unweighted graph", () => {
    expect(read({ weighted: false, minWeight: "" }).options).toBeDefined();
  });
});
