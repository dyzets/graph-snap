import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addNode } from "../../../src/core/commands/index.ts";
import type { Drawing } from "../../../src/core/drawing.ts";
import type { EditorState } from "../../../src/core/graph.ts";
import {
  AUTOSAVE_DELAY_MS,
  startAutosave,
} from "../../../src/store/autosave.ts";
import { createEditorStore } from "../../../src/store/editor-store.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const store = createEditorStore();
  const s = () => store.getState();
  const save = vi.fn<(state: EditorState, drawing: Drawing) => boolean>(
    () => true,
  );
  const autosave = startAutosave(store, save);
  return {
    s,
    save,
    autosave,
    status: () => autosave.status.getState(),
    edit: () => s().dispatch(addNode(s().editor, "canvas")),
    wait: (ms = AUTOSAVE_DELAY_MS) => vi.advanceTimersByTime(ms),
  };
}

describe("autosave", () => {
  it("saves once, 500 ms after the last change", () => {
    const { s, save, edit, wait, status } = setup();
    edit();
    wait(AUTOSAVE_DELAY_MS - 1);
    edit();
    wait(AUTOSAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();
    expect(status()).toBe("pending");
    wait(1);
    expect(save).toHaveBeenCalledExactlyOnceWith(s().editor, []);
    expect(status()).toBe("saved");
  });

  it("saves a change of the drawing alone", () => {
    const { s, save, wait } = setup();
    const drawing = [{ color: null, points: [{ x: 1, y: 2 }] }];
    s().setDrawing(drawing, "command.draw");
    wait();
    expect(save).toHaveBeenCalledExactlyOnceWith(s().editor, drawing);
  });

  it("does not save when neither graph nor layout changed", () => {
    const { s, save, wait, autosave, status } = setup();
    s().noteKeystroke();
    s().setLayoutRunning(true);
    s().setLayoutRunning(false);
    wait();
    autosave.flush();
    expect(save).not.toHaveBeenCalled();
    expect(status()).toBe("saved");
  });

  it("waits for layout to stop, then saves the final positions", () => {
    const { s, save, edit, wait } = setup();
    edit();
    s().setLayoutRunning(true);
    for (let x = 0; x < 5; x++) {
      s().updateLayout(new Map([[0, { x, y: 0 }]]));
      wait();
    }
    expect(save).not.toHaveBeenCalled();
    s().setLayoutRunning(false);
    wait();
    expect(save).toHaveBeenCalledExactlyOnceWith(s().editor, []);
    expect(s().editor.layout.get(0)?.x).toBe(4);
  });

  it("waits when layout starts from a listener that runs before it", () => {
    const store = createEditorStore();
    const s = () => store.getState();
    store.subscribe((now, before) => {
      if (now.editor !== before.editor) s().setLayoutRunning(true);
    });
    const save = vi.fn(() => true);
    startAutosave(store, save);
    s().dispatch(addNode(s().editor, "canvas"));
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
  });

  it("flush saves at once, even during layout, and cancels the timer", () => {
    const { s, save, edit, wait, autosave } = setup();
    edit();
    s().setLayoutRunning(true);
    autosave.flush();
    expect(save).toHaveBeenCalledOnce();
    s().setLayoutRunning(false);
    wait();
    expect(save).toHaveBeenCalledOnce();
  });

  it("shows a failure until a later save succeeds", () => {
    const { save, edit, wait, autosave, status } = setup();
    save.mockReturnValueOnce(false);
    edit();
    wait();
    expect(status()).toBe("failed");
    edit();
    expect(status()).toBe("failed");
    wait();
    expect(status()).toBe("saved");

    save.mockReturnValueOnce(false);
    edit();
    wait();
    autosave.flush();
    expect(status()).toBe("saved");
  });

  it("stops", () => {
    const { save, edit, wait, autosave } = setup();
    edit();
    autosave.stop();
    edit();
    wait();
    expect(save).not.toHaveBeenCalled();
  });
});
