export interface EditorDisposable {
  dispose(): void;
}

export interface EditorPosition {
  lineNumber: number;
  column: number;
}

export interface EditorRange {
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}

export interface EditorSelection extends EditorRange {
  isEmpty(): boolean;
}

export interface EditorMatch {
  range: EditorRange;
  matches?: string[];
}

export interface EditorDecoration {
  range: EditorRange;
  options?: {
    className?: string;
    stickiness?: number;
  };
}

export interface EditorDecorationsCollection {
  set(decorations: EditorDecoration[]): void;
  clear(): void;
}

export interface EditorOptions {
  fontSize?: number;
  fontFamily?: string;
  wordWrap?: boolean;
  ariaLabel?: string;
}

export interface EditorDocument {
  getValue(): string;
  setValue(value: string): void;
  getValueInRange(range: EditorRange): string;
  getFullRange(): EditorRange;
  findMatches(
    searchString: string,
    searchOnlyEditableRange: boolean,
    isRegex: boolean,
    matchCase: boolean,
    wordSeparators: string | null,
    captureMatches: boolean,
    limitResultCount?: number,
  ): EditorMatch[];
  onDidChangeContent(listener: () => void): EditorDisposable;
  getLanguageId(): string;
  isDisposed(): boolean;
  dispose(): void;
}

export interface EditorAction {
  id: string;
  label: string;
  keybindings?: number[];
  run: () => void;
}

export interface EditorInstance {
  getDocument(): EditorDocument | null;
  setDocument(document: EditorDocument | null): void;
  getSelection(): EditorSelection | null;
  getPosition(): EditorPosition | null;
  setPosition(position: EditorPosition): void;
  executeEdits(source: string, edits: Array<{ range: EditorRange; text: string }>): void;
  focus(): void;
  revealRangeInCenter(range: EditorRange): void;
  createDecorationsCollection(): EditorDecorationsCollection;
  getTargetAtClientPoint(clientX: number, clientY: number): { position: EditorPosition } | null;
  onDidChangeDocument(listener: () => void): EditorDisposable;
  onDidFocusEditorText(listener: () => void): EditorDisposable;
  onDidChangeCursorPosition(
    listener: (event: { position: EditorPosition }) => void,
  ): EditorDisposable;
  addCommand(keybinding: number, handler: () => void): void;
  addAction(action: EditorAction): void;
  trigger(source: string, handlerId: string, payload: unknown): boolean;
}
