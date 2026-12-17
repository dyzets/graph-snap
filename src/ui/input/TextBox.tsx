import { standardKeymap } from "@codemirror/commands";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import { Annotation, EditorState, type Text } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  placeholder,
  type ViewUpdate,
} from "@codemirror/view";
import { useEffect, useRef } from "react";
import type { Diagnostic } from "../../core/text-cp/index.ts";
import { t, translate } from "../../i18n/index.ts";
import type { EditorSession } from "../editor-session.ts";
import { textChange } from "./text-change.ts";
import "./text-box.css";

/** Marks changes that come from the store, which must not be sent back to it. */
const fromStore = Annotation.define<true>();

/**
 * The CP text of the graph (spec 3.1). CodeMirror's own history is left out: undo and redo
 * go through the app's command stack (D6).
 */
export default function TextBox({
  session,
}: {
  readonly session: EditorSession;
}) {
  const parent = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (parent.current === null) return;
    const { store, textSync } = session;

    const onUpdate = (update: ViewUpdate) => {
      const sent = update.transactions.some((tr) => tr.annotation(fromStore));
      if (update.docChanged && !sent) {
        textSync.edited(update.state.doc.toString(), replacedAll(update));
      }
    };

    const view = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: store.getState().textView.text,
        extensions: [
          lineNumbers(),
          lintGutter(),
          drawSelection(),
          highlightActiveLine(),
          keymap.of(standardKeymap),
          placeholder(t("input.placeholder")),
          EditorView.contentAttributes.of({ "aria-label": t("input.label") }),
          EditorView.updateListener.of(onUpdate),
          EditorView.domEventHandlers({
            blur: () => {
              textSync.left();
            },
            // Undo from the browser's menu: the keys are handled for the whole page.
            beforeinput: (event) => {
              if (event.inputType === "historyUndo") session.undo();
              else if (event.inputType === "historyRedo") session.redo();
              else return false;
              event.preventDefault();
              return true;
            },
          }),
        ],
      }),
    });

    const showDiagnostics = () => {
      const { diagnostics } = store.getState().textView;
      view.dispatch(
        setDiagnostics(
          view.state,
          diagnostics.map((d) => toMark(view.state.doc, d)),
        ),
      );
    };
    showDiagnostics();

    const unsubscribe = store.subscribe((now, before) => {
      if (now.textView === before.textView) return;
      const shown = view.state.doc.toString();
      if (shown !== now.textView.text) {
        view.dispatch({
          changes: textChange(shown, now.textView.text),
          annotations: fromStore.of(true),
        });
      }
      showDiagnostics();
    });

    return () => {
      unsubscribe();
      textSync.flush();
      view.destroy();
    };
  }, [session]);

  return <div ref={parent} className="text-box" />;
}

/** Whether one change replaced everything, as pasting over the whole text does. */
function replacedAll({ changes, startState }: ViewUpdate): boolean {
  const { length } = startState.doc;
  let all = false;
  changes.iterChangedRanges((from, to) => {
    all ||= length > 0 && from === 0 && to === length;
  });
  return all;
}

function toMark(doc: Text, diagnostic: Diagnostic) {
  const { from, to } = doc.line(Math.min(diagnostic.line, doc.lines));
  return {
    from,
    to,
    severity: diagnostic.severity,
    message: translate(diagnostic),
  };
}
