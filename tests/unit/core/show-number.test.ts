import { expect, it } from "vitest";
import { showNumber } from "../../../src/core/show-number.ts";

it.each([
  [0.1 + 0.2, "0.3"],
  [7, "7"],
  [-2.5, "-2.5"],
  [123_456_789, "123456789"],
  [1_000_000.25, "1000000.25"],
  [Infinity, "Infinity"],
])("%d is shown as %s", (value, text) => {
  expect(showNumber(value)).toBe(text);
});
