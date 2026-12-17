import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addNode } from "../../../src/core/commands/index.ts";
import {
  createEditorStore,
  TYPING_PAUSE_MS,
} from "../../../src/store/editor-store.ts";
import { createViewStore } from "../../../src/ui/canvas/view-store.ts";
import {
  createTextSync,
  PARSE_DELAY_MS,
} from "../../../src/ui/input/text-sync.ts";
import { noticeLostLines } from "../../../src/ui/lost-lines.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const store = createEditorStore();
  const view = createViewStore(store);
  noticeLostLines(store, view);
  const sync = createTextSync(store);
  const s = () => store.getState();
  return {
    s,
    sync,
    notice: () => view.getState().notice?.msg,
    clearNotice: () => {
      view.setState({ notice: undefined });
    },
    edges: () => s().editor.graph.edges.size,
    type: (text: string, replaced = false) => {
      sync.edited(text, replaced);
      vi.advanceTimersByTime(PARSE_DELAY_MS);
    },
  };
}

describe("text sync", () => {
  it("reads the text once typing has stopped for a moment", () => {
    const { sync, edges } = setup();
    sync.edited("2 1\n1", false);
    vi.advanceTimersByTime(PARSE_DELAY_MS - 1);
    sync.edited("2 1\n1 2", false);
    vi.advanceTimersByTime(PARSE_DELAY_MS - 1);
    expect(edges()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(edges()).toBe(1);
  });

  it("flush reads waiting text at once, and only once", () => {
    const { sync, s, edges } = setup();
    sync.edited("2 1\n1 2", false);
    sync.flush();
    expect(edges()).toBe(1);
    s().undo();
    vi.advanceTimersByTime(PARSE_DELAY_MS);
    sync.flush();
    expect(edges()).toBe(0);
  });

  it("makes one undo step of typing without a pause (D18)", () => {
    const { type, sync, s } = setup();
    type("2 1");
    type("2 1\n1 2");
    expect(s().past).toHaveLength(1);
    vi.advanceTimersByTime(TYPING_PAUSE_MS);
    type("2 1\n2 1");
    expect(s().past).toHaveLength(2);
    sync.left();
    type("2 1\n1 1");
    expect(s().past).toHaveLength(3);
  });

  it("drops header choices when the text is replaced or was empty for a moment", () => {
    const { type, sync, s } = setup();
    const choose = () => {
      s().setHeader("none");
      expect(s().textView.overrides.header).toBe("none");
    };
    type("3 3\n1 2");
    choose();
    type("3 3\n1 2\n2 3");
    expect(s().textView.overrides.header).toBe("none");
    type("3 1\n1 2", true);
    expect(s().textView.overrides.header).toBeUndefined();

    choose();
    sync.edited("", false);
    sync.edited("3", false);
    type("3 2");
    expect(s().textView.overrides.header).toBeUndefined();
  });
});

describe("lines with errors lost to a canvas edit (D14)", () => {
  it("gives a notice when an edit drops them, not on undo", () => {
    const { type, s, notice, clearNotice } = setup();
    type("2 1\n1 2\noops");
    expect(notice()).toBeUndefined();
    s().dispatch(addNode(s().editor, "canvas"));
    expect(notice()).toBe("input.linesLost");
    expect(s().textView.text).toBe("3 1\n1 2");

    clearNotice();
    s().undo();
    expect(s().textView.text).toBe("2 1\n1 2\noops");
    expect(notice()).toBeUndefined();
  });

  it("stays quiet when nothing was wrong or the user fixed it", () => {
    const { type, s, notice } = setup();
    type("2 1\noops");
    type("2 1\n1 2");
    s().dispatch(addNode(s().editor, "canvas"));
    expect(notice()).toBeUndefined();
  });
});
