import {
  Compartment,
  EditorSelection as CMSelection,
  EditorState,
  StateEffect,
  StateField,
  type Extension,
  type Text,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
  redo,
  undo,
} from "@codemirror/commands";
import { selectNextOccurrence, selectSelectionMatches } from "@codemirror/search";
import {
  HighlightStyle,
  StreamLanguage,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import { xml } from "@codemirror/lang-xml";
import { yaml } from "@codemirror/lang-yaml";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { detectLanguage } from "@/lib/detect";
import { escapeRegExp } from "@/lib/replace";
import { matchesKeybinding } from "./keybindings";
import type {
  EditorAction,
  EditorDecoration,
  EditorDisposable,
  EditorDocument,
  EditorInstance,
  EditorMatch,
  EditorOptions,
  EditorPosition,
  EditorRange,
  EditorSelection,
} from "./types";

const languageCompartment = new Compartment();
const themeCompartment = new Compartment();
const optionsCompartment = new Compartment();

const setSearchDecorations = StateEffect.define<DecorationSet>();

const searchDecorationField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setSearchDecorations)) next = effect.value;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const highlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword], class: "ww-tok-keyword" },
  { tag: [t.string, t.special(t.string)], class: "ww-tok-string" },
  { tag: [t.number, t.bool, t.null], class: "ww-tok-literal" },
  { tag: t.comment, class: "ww-tok-comment" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], class: "ww-tok-function" },
  { tag: [t.typeName, t.className, t.namespace], class: "ww-tok-type" },
  { tag: [t.propertyName, t.attributeName], class: "ww-tok-property" },
  { tag: t.tagName, class: "ww-tok-tag" },
  { tag: t.heading, class: "ww-tok-heading" },
  { tag: [t.link, t.url], class: "ww-tok-link" },
  { tag: [t.operator, t.punctuation, t.bracket], class: "ww-tok-punctuation" },
]);

const baseTheme = EditorView.theme({
  "&": {
    height: "100%",
    width: "100%",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    overflow: "auto",
    lineHeight: "1.6",
  },
  ".cm-content": {
    caretColor: "var(--foreground)",
    padding: "10px 0",
  },
  ".cm-line": { padding: "0 8px" },
  ".cm-gutters": {
    backgroundColor: "var(--background)",
    color: "var(--muted-foreground)",
    border: "0 solid var(--border)",
  },
  ".cm-gutters.cm-gutters-before": { borderRightWidth: "1px" },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in oklab, var(--accent) 45%, transparent)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
  ".cm-selectionBackground": {
    backgroundColor: "color-mix(in oklab, var(--primary) 28%, transparent)",
  },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
    backgroundColor: "color-mix(in oklab, var(--primary) 28%, transparent)",
  },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
});

const multiCursorKeymap = [
  { key: "Mod-d", run: selectNextOccurrence },
  { key: "Mod-Shift-l", run: selectSelectionMatches },
];
const redoKeymap = [{ key: "Mod-Shift-z", run: redo, preventDefault: true }];

const adapterByView = new WeakMap<EditorView, CodeMirrorEditorAdapter>();

function detectLineSeparator(text: string): string {
  return text.match(/\r\n|\r|\n/)?.[0] ?? "\n";
}

function normalizeLineSeparators(text: string, lineSeparator: string): string {
  return text.replace(/\r\n?|\n/g, lineSeparator);
}

function languageExtension(languageId: string): Extension {
  switch (languageId) {
    case "json":
      return json();
    case "html":
      return html();
    case "css":
      return css();
    case "javascript":
      return javascript();
    case "typescript":
      return javascript({ typescript: true });
    case "markdown":
      return markdown();
    case "python":
      return python();
    case "xml":
      return xml();
    case "sql":
      return sql();
    case "yaml":
      return yaml();
    case "shell":
      return StreamLanguage.define(shell);
    default:
      return [];
  }
}

function optionsExtension(options: EditorOptions = {}): Extension {
  const fontSize = options.fontSize ?? 14;
  const fontFamily = options.fontFamily ?? "ui-monospace, SFMono-Regular, Consolas, monospace";
  return [
    EditorView.theme({
      "&": { fontSize: `${fontSize}px`, fontFamily },
      ".cm-scroller": { fontFamily },
      ".cm-gutters": { fontFamily },
      ".cm-content": { fontFamily },
    }),
    ...(options.wordWrap === false ? [] : [EditorView.lineWrapping]),
    ...(options.ariaLabel
      ? [EditorView.contentAttributes.of({ "aria-label": options.ariaLabel })]
      : []),
  ];
}

function themeExtension(theme = "light"): Extension {
  return EditorView.darkTheme.of(theme === "dark");
}

function createBaseState(text: string, languageId = "plaintext"): EditorState {
  const lineSeparator = detectLineSeparator(text);
  return EditorState.create({
    doc: normalizeLineSeparators(text, lineSeparator),
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      rectangularSelection(),
      crosshairCursor(),
      syntaxHighlighting(highlightStyle),
      indentUnit.of("    "),
      EditorState.tabSize.of(4),
      EditorState.lineSeparator.of(lineSeparator),
      EditorView.clipboardInputFilter.of((input) => normalizeLineSeparators(input, lineSeparator)),
      baseTheme,
      languageCompartment.of(languageExtension(languageId)),
      themeCompartment.of(themeExtension()),
      optionsCompartment.of(optionsExtension()),
      keymap.of([
        ...multiCursorKeymap,
        ...redoKeymap,
        indentWithTab,
        ...defaultKeymap,
        ...historyKeymap,
      ]),
      searchDecorationField,
      EditorView.updateListener.of((update) =>
        adapterByView.get(update.view)?.handleUpdate(update),
      ),
    ],
  });
}

export function createDiffEditorExtensions(
  languageId = "plaintext",
  theme = "light",
  options: EditorOptions = {},
): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    highlightSpecialChars(),
    drawSelection(),
    syntaxHighlighting(highlightStyle),
    indentUnit.of("    "),
    EditorState.tabSize.of(4),
    baseTheme,
    languageCompartment.of(languageExtension(languageId)),
    themeCompartment.of(themeExtension(theme)),
    optionsCompartment.of(optionsExtension(options)),
    EditorState.readOnly.of(true),
    EditorView.editable.of(false),
  ];
}

export function reconfigureDiffEditorView(
  view: EditorView,
  languageId = "plaintext",
  theme = "light",
  options: EditorOptions = {},
) {
  view.dispatch({
    effects: [
      languageCompartment.reconfigure(languageExtension(languageId)),
      themeCompartment.reconfigure(themeExtension(theme)),
      optionsCompartment.reconfigure(optionsExtension(options)),
    ],
  });
}

function positionToOffset(doc: Text, position: EditorPosition): number {
  const lineNumber = Math.min(Math.max(1, Math.trunc(position.lineNumber)), doc.lines);
  const line = doc.line(lineNumber);
  const column = Math.min(Math.max(1, Math.trunc(position.column)), line.length + 1);
  return line.from + column - 1;
}

function offsetToPosition(doc: Text, offset: number): EditorPosition {
  const line = doc.lineAt(Math.min(Math.max(0, offset), doc.length));
  return { lineNumber: line.number, column: offset - line.from + 1 };
}

function rangeToOffsets(doc: Text, range: EditorRange): { from: number; to: number } {
  const from = positionToOffset(doc, {
    lineNumber: range.startLineNumber,
    column: range.startColumn,
  });
  const to = positionToOffset(doc, {
    lineNumber: range.endLineNumber,
    column: range.endColumn,
  });
  return from <= to ? { from, to } : { from: to, to: from };
}

function selectionToRange(selection: EditorSelection): EditorRange {
  return {
    startLineNumber: selection.startLineNumber,
    startColumn: selection.startColumn,
    endLineNumber: selection.endLineNumber,
    endColumn: selection.endColumn,
  };
}

class CodeMirrorDocument implements EditorDocument {
  private state: EditorState;
  private languageId: string;
  private disposed = false;
  private boundView: EditorView | null = null;
  private languageTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(text: string, languageId: string) {
    this.languageId = languageId;
    this.state = createBaseState(text, languageId);
  }

  getState(): EditorState {
    return this.boundView?.state ?? this.state;
  }

  captureState(state: EditorState) {
    if (!this.disposed) this.state = state;
  }

  bindView(view: EditorView | null) {
    this.boundView = view;
  }

  getValue(): string {
    return this.getState().sliceDoc();
  }

  setValue(value: string) {
    if (this.disposed || value === this.getValue()) return;
    const state = this.getState();
    const changes = {
      from: 0,
      to: state.doc.length,
      insert: normalizeLineSeparators(value, state.lineBreak),
    };
    if (this.boundView) {
      this.boundView.dispatch({
        changes,
        annotations: isolateHistory.of("full"),
        userEvent: "ww-set",
      });
      return;
    }
    this.state = this.state.update({ changes, annotations: isolateHistory.of("full") }).state;
    this.notifyContentChange();
  }

  getValueInRange(range: EditorRange): string {
    const state = this.getState();
    const { from, to } = rangeToOffsets(state.doc, range);
    return state.sliceDoc(from, to);
  }

  getFullRange(): EditorRange {
    const doc = this.getState().doc;
    const lastLine = doc.line(doc.lines);
    return {
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: lastLine.number,
      endColumn: lastLine.length + 1,
    };
  }

  findMatches(
    searchString: string,
    _searchOnlyEditableRange: boolean,
    isRegex: boolean,
    matchCase: boolean,
    _wordSeparators: string | null,
    captureMatches: boolean,
    limitResultCount?: number,
  ): EditorMatch[] {
    if (!searchString) return [];
    if (limitResultCount === 0) return [];
    const state = this.getState();
    const source = state.doc.toString();
    let pattern: RegExp;
    try {
      pattern = new RegExp(
        isRegex ? searchString : escapeRegExp(searchString),
        "g" + (matchCase ? "" : "i"),
      );
    } catch {
      return [];
    }

    const matches: EditorMatch[] = [];
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source)) !== null) {
      const from = offsetToPosition(state.doc, match.index);
      const to = offsetToPosition(state.doc, match.index + match[0].length);
      matches.push({
        range: {
          startLineNumber: from.lineNumber,
          startColumn: from.column,
          endLineNumber: to.lineNumber,
          endColumn: to.column,
        },
        matches: captureMatches ? [...match] : undefined,
      });
      if (match.index === pattern.lastIndex) pattern.lastIndex++;
      if (typeof limitResultCount === "number" && matches.length >= limitResultCount) break;
    }
    return matches;
  }

  onDidChangeContent(listener: () => void): EditorDisposable {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  getLanguageId(): string {
    return this.languageId;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  notifyContentChange() {
    for (const listener of this.listeners) listener();
    this.scheduleLanguageUpdate();
  }

  private scheduleLanguageUpdate() {
    if (this.disposed) return;
    if (this.languageTimer) clearTimeout(this.languageTimer);
    this.languageTimer = setTimeout(() => {
      this.languageTimer = null;
      if (this.disposed) return;
      const next = detectLanguage(this.getValue());
      if (next === this.languageId) return;
      this.languageId = next;
      const effect = languageCompartment.reconfigure(languageExtension(next));
      if (this.boundView) this.boundView.dispatch({ effects: effect });
      else this.state = this.state.update({ effects: effect }).state;
    }, 350);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.languageTimer) clearTimeout(this.languageTimer);
    this.languageTimer = null;
    this.listeners.clear();
    this.boundView = null;
  }
}

export function createEditorDocument(
  text: string,
  languageId = detectLanguage(text),
): EditorDocument {
  return new CodeMirrorDocument(text, languageId);
}

interface AdapterConfig {
  host: HTMLElement;
  document: EditorDocument | null;
  theme?: string;
  options?: EditorOptions;
  onDocumentChange?: (value: string, document: EditorDocument | null) => void;
}

export class CodeMirrorEditorAdapter implements EditorInstance {
  readonly view: EditorView;
  private currentDocument: CodeMirrorDocument | null = null;
  private theme: string;
  private options: EditorOptions;
  private readonly onDocumentChange?: (value: string, document: EditorDocument | null) => void;
  private readonly documentListeners = new Set<() => void>();
  private readonly focusListeners = new Set<() => void>();
  private readonly cursorListeners = new Set<(event: { position: EditorPosition }) => void>();
  private readonly keyBindings: Array<{ keybinding: number; handler: () => void }> = [];

  constructor(config: AdapterConfig) {
    this.theme = config.theme ?? "light";
    this.options = config.options ?? {};
    this.onDocumentChange = config.onDocumentChange;
    const initialDocument = config.document as CodeMirrorDocument | null;
    const state = initialDocument?.getState() ?? createBaseState("");
    this.view = new EditorView({ state, parent: config.host });
    adapterByView.set(this.view, this);
    this.view.dom.addEventListener("keydown", this.handleKeydown, true);
    this.view.dom.addEventListener("focusin", this.handleFocus);
    this.currentDocument = initialDocument;
    initialDocument?.bindView(this.view);
    this.applyTheme();
    this.applyOptions();
  }

  handleUpdate(update: ViewUpdate) {
    this.currentDocument?.captureState(update.state);
    if (update.docChanged) {
      const value = update.state.sliceDoc();
      this.currentDocument?.notifyContentChange();
      this.onDocumentChange?.(value, this.currentDocument);
    }
    if (update.docChanged || update.selectionSet) this.emitCursor();
  }

  private emitCursor() {
    const position = this.getPosition();
    if (!position) return;
    for (const listener of this.cursorListeners) listener({ position });
  }

  private handleFocus = () => {
    for (const listener of this.focusListeners) listener();
  };

  private handleKeydown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    for (const binding of this.keyBindings) {
      if (!matchesKeybinding(event, binding.keybinding)) continue;
      event.preventDefault();
      event.stopPropagation();
      binding.handler();
      return;
    }
  };

  getDocument(): EditorDocument | null {
    return this.currentDocument;
  }

  setDocument(document: EditorDocument | null) {
    const next = document as CodeMirrorDocument | null;
    if (next === this.currentDocument) return;
    if (this.currentDocument) {
      this.currentDocument.captureState(this.view.state);
      if (this.view.state.field(searchDecorationField, false) !== Decoration.none) {
        this.currentDocument.captureState(
          this.view.state.update({ effects: setSearchDecorations.of(Decoration.none) }).state,
        );
      }
      this.currentDocument.bindView(null);
    }
    this.currentDocument = next;
    const state = next?.getState() ?? createBaseState("");
    this.view.setState(state);
    next?.bindView(this.view);
    this.applyTheme();
    this.applyOptions();
    for (const listener of this.documentListeners) listener();
    this.emitCursor();
  }

  getSelection(): EditorSelection | null {
    const selection = this.view.state.selection.main;
    const start = offsetToPosition(this.view.state.doc, selection.from);
    const end = offsetToPosition(this.view.state.doc, selection.to);
    return {
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column,
      isEmpty: () => selection.empty,
    };
  }

  getPosition(): EditorPosition | null {
    if (!this.currentDocument) return null;
    return offsetToPosition(this.view.state.doc, this.view.state.selection.main.head);
  }

  setPosition(position: EditorPosition) {
    const offset = positionToOffset(this.view.state.doc, position);
    this.view.dispatch({ selection: CMSelection.cursor(offset) });
  }

  executeEdits(source: string, edits: Array<{ range: EditorRange; text: string }>) {
    if (edits.length === 0) return;
    const doc = this.view.state.doc;
    const lineSeparator = this.view.state.lineBreak;
    const changes = edits
      .map((edit) => ({
        from: rangeToOffsets(doc, edit.range).from,
        to: rangeToOffsets(doc, edit.range).to,
        insert: normalizeLineSeparators(edit.text, lineSeparator),
      }))
      .sort((a, b) => a.from - b.from || a.to - b.to);
    this.view.dispatch({
      changes,
      annotations: isolateHistory.of("full"),
      userEvent: source,
    });
  }

  focus() {
    this.view.focus();
  }

  revealRangeInCenter(range: EditorRange) {
    const { from } = rangeToOffsets(this.view.state.doc, range);
    this.view.dispatch({
      effects: EditorView.scrollIntoView(from, { y: "center", x: "nearest" }),
    });
  }

  createDecorationsCollection() {
    return {
      set: (decorations: EditorDecoration[]) => {
        const ranges = decorations
          .map((decoration) => {
            const { from, to } = rangeToOffsets(this.view.state.doc, decoration.range);
            if (from >= to) return null;
            return Decoration.mark({
              class: decoration.options?.className ?? "",
            }).range(from, to);
          })
          .filter((range): range is NonNullable<typeof range> => range !== null)
          .sort((a, b) => a.from - b.from || a.to - b.to);
        this.view.dispatch({
          effects: setSearchDecorations.of(Decoration.set(ranges, true)),
        });
      },
      clear: () => {
        this.view.dispatch({ effects: setSearchDecorations.of(Decoration.none) });
      },
    };
  }

  getTargetAtClientPoint(clientX: number, clientY: number): { position: EditorPosition } | null {
    const offset = this.view.posAtCoords({ x: clientX, y: clientY }, false);
    if (offset == null) return null;
    return { position: offsetToPosition(this.view.state.doc, offset) };
  }

  onDidChangeDocument(listener: () => void): EditorDisposable {
    this.documentListeners.add(listener);
    return { dispose: () => this.documentListeners.delete(listener) };
  }

  onDidFocusEditorText(listener: () => void): EditorDisposable {
    this.focusListeners.add(listener);
    return { dispose: () => this.focusListeners.delete(listener) };
  }

  onDidChangeCursorPosition(
    listener: (event: { position: EditorPosition }) => void,
  ): EditorDisposable {
    this.cursorListeners.add(listener);
    return { dispose: () => this.cursorListeners.delete(listener) };
  }

  addCommand(keybinding: number, handler: () => void) {
    this.keyBindings.push({ keybinding, handler });
  }

  addAction(action: EditorAction) {
    for (const keybinding of action.keybindings ?? []) {
      this.keyBindings.push({ keybinding, handler: action.run });
    }
  }

  trigger(source: string, handlerId: string, payload: unknown): boolean {
    void source;
    void payload;
    if (handlerId === "undo") return undo(this.view);
    if (handlerId === "redo") return redo(this.view);
    return false;
  }

  setTheme(theme: string) {
    if (theme === this.theme) return;
    this.theme = theme;
    this.applyTheme();
  }

  updateOptions(options: EditorOptions) {
    this.options = options;
    this.applyOptions();
  }

  private applyTheme() {
    this.view.dispatch({
      effects: themeCompartment.reconfigure(themeExtension(this.theme)),
    });
  }

  private applyOptions() {
    this.view.dispatch({
      effects: optionsCompartment.reconfigure(optionsExtension(this.options)),
    });
  }

  destroy() {
    this.view.dom.removeEventListener("keydown", this.handleKeydown, true);
    this.view.dom.removeEventListener("focusin", this.handleFocus);
    adapterByView.delete(this.view);
    this.currentDocument?.bindView(null);
    this.currentDocument = null;
    this.view.destroy();
  }
}

export function createCodeMirrorEditor(config: AdapterConfig): CodeMirrorEditorAdapter {
  return new CodeMirrorEditorAdapter(config);
}

export { selectionToRange };
