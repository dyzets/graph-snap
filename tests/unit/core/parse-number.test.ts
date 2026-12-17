import { expect, it } from "vitest";
import { parseNumber } from "../../../src/core/text-cp/index.ts";

it.each([
  ["5", 5],
  ["-2.5", -2.5],
  ["+.5", 0.5],
  ["1e3", 1000],
  ["-0", 0],
])("reads %s", (token, value) => {
  expect(parseNumber(token)).toBe(value);
});

it.each(["", "x", "0x10", "Infinity", "1e999", "1 2", "--1", "1,5"])(
  "refuses %j",
  (token) => {
    expect(parseNumber(token)).toBeUndefined();
  },
);
