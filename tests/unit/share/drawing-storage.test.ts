import { expect, it } from "vitest";
import {
  DRAWING_KEY,
  loadDrawing,
  saveDrawing,
} from "../../../src/share/drawing-storage.ts";
import { blockedStorage, memoryStorage } from "../../support/memory-storage.ts";

it("loads what it saved, to a tenth of a pixel", () => {
  const storage = memoryStorage();
  const drawing = [
    {
      color: "#990001",
      points: [
        { x: 1.23, y: -4 },
        { x: 5, y: 6 },
      ],
    },
    { color: null, points: [{ x: 0, y: 0 }] },
  ];
  expect(saveDrawing(storage, drawing)).toBe(true);
  expect(loadDrawing(storage)).toEqual([
    {
      color: "#990001",
      points: [
        { x: 1.2, y: -4 },
        { x: 5, y: 6 },
      ],
    },
    { color: null, points: [{ x: 0, y: 0 }] },
  ]);
});

it.each([
  "not json",
  "null",
  "[]",
  '{"v":2,"strokes":[[null,[1,2]]]}',
  '{"v":1,"strokes":5}',
  '{"v":1,"strokes":[7,["red",[1,2]],["#990001",["x",2]],[null,[]],[null]]}',
])("reads nothing from %s", (text) => {
  const storage = memoryStorage();
  storage.setItem(DRAWING_KEY, text);
  expect(loadDrawing(storage)).toEqual([]);
});

it("does without storage", () => {
  expect(saveDrawing(blockedStorage, [])).toBe(false);
  expect(loadDrawing(blockedStorage)).toEqual([]);
});
