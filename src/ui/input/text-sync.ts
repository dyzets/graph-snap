import type { EditorStore } from "../../store/editor-store.ts";

/** Typing is read this long after it stops (spec 3.1). */
export const PARSE_DELAY_MS = 150;

/** Carries typing from the text box to the store, a moment after it stops. */
export interface TextSync {
  /** On every change the user makes. `replaced`: the whole text was replaced (D34). */
  edited(text: string, replaced: boolean): void;
  /** Reads waiting text now, so that nothing else acts on an older graph. */
  flush(): void;
  /** When the text box loses focus. */
  left(): void;
}

export function createTextSync(store: EditorStore): TextSync {
  let waiting:
    { readonly text: string; readonly replaced: boolean } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = (): void => {
    clearTimeout(timer);
    if (waiting === undefined) return;
    const { text, replaced } = waiting;
    waiting = undefined;
    store.getState().setText(text, { replaced });
  };

  return {
    edited: (text, replaced) => {
      store.getState().noteKeystroke();
      waiting = {
        text,
        // A text that was cleared for a moment starts afresh, even if typing went on.
        replaced:
          replaced || text.trim() === "" || (waiting?.replaced ?? false),
      };
      clearTimeout(timer);
      timer = setTimeout(flush, PARSE_DELAY_MS);
    },
    flush,
    left: () => {
      flush();
      store.getState().closeTyping();
    },
  };
}
