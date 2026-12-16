import type { EditorDocument, EditorInstance, EditorMatch, EditorRange } from "@/lib/editor/types";

/** 供组件测试使用的编辑器 / 文档轻量 mock（真实编辑器行为交给 E2E） */

export type MockRange = EditorRange;

export interface MockDocument extends EditorDocument {
  getValue: () => string;
  setValue: (v: string) => void;
  getValueInRange: (r: MockRange) => string;
  getFullRange: () => MockRange;
  findMatches: (
    query: string,
    searchOnlyEditableRange: boolean,
    isRegex: boolean,
    matchCase: boolean,
    wordSeparators: unknown,
    captureMatches: boolean,
    limitResultCount?: number,
  ) => EditorMatch[];
  onDidChangeContent: (fn: () => void) => { dispose: () => void };
  getLineCount: () => number;
}

export interface MockEditor {
  editor: EditorInstance;
  document: MockDocument;
  /** 模拟在同一编辑器实例上换绑文档（切换工作区），会触发 onDidChangeDocument */
  swapDocument: (next: MockDocument) => void;
  /** 当前挂载的文档 */
  currentDocument: () => MockDocument;
  /** executeEdits 调用记录，便于断言 */
  editsLog: Array<{ source: string; edits: Array<{ range: MockRange; text: string }> }>;
  /** 当前活跃的内容变化订阅数量，用于断言订阅是否被正确释放 */
  /** 订阅记录归属本 mock 创建的那个文档（一个 mock 对应一个文档） */
  listenerCount: () => number;
  getValue: () => string;
  setValue: (v: string) => void;
}

export interface MockEditorOptions {
  /** 初始选区；默认光标位于 1:1（空选区）。传 null 表示无选区 */
  selection?: MockRange | null;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function createMockEditor(initialValue = "", options: MockEditorOptions = {}): MockEditor {
  let value = initialValue;
  let editorDisposed = false;
  let documentDisposed = false;
  const selection: MockRange | null =
    options.selection ??
    ({ startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 } satisfies MockRange);
  const contentListeners: Array<() => void> = [];

  const notify = () => contentListeners.forEach((fn) => fn());

  const posToOffset = (line: number, col: number) => {
    const lines = value.split("\n");
    let offset = 0;
    for (let i = 0; i < line - 1; i++) offset += (lines[i]?.length ?? 0) + 1;
    const lineLen = lines[line - 1]?.length ?? 0;
    return offset + Math.min(Math.max(col, 1), lineLen + 1) - 1;
  };

  const offsetToPos = (offset: number) => {
    const before = value.slice(0, offset);
    const lines = before.split("\n");
    return { line: lines.length, col: (lines[lines.length - 1]?.length ?? 0) + 1 };
  };

  const rangeToText = (r: MockRange) => {
    const lines = value.split("\n");
    if (r.startLineNumber === r.endLineNumber) {
      return lines[r.startLineNumber - 1]?.slice(r.startColumn - 1, r.endColumn - 1) ?? "";
    }
    const parts: string[] = [];
    for (let i = r.startLineNumber; i <= r.endLineNumber; i++) {
      const line = lines[i - 1] ?? "";
      if (i === r.startLineNumber) parts.push(line.slice(r.startColumn - 1));
      else if (i === r.endLineNumber) parts.push(line.slice(0, r.endColumn - 1));
      else parts.push(line);
    }
    return parts.join("\n");
  };

  const applyEdit = (r: MockRange, text: string) => {
    const start = posToOffset(r.startLineNumber, r.startColumn);
    const end = posToOffset(r.endLineNumber, r.endColumn);
    value = value.slice(0, start) + text + value.slice(end);
    notify();
  };

  const editsLog: MockEditor["editsLog"] = [];

  const document: MockDocument = {
    getValue: () => value,
    setValue: (v) => {
      value = v;
      notify();
    },
    getValueInRange: (r) => rangeToText(r),
    getFullRange: () => ({
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: value.split("\n").length,
      endColumn: (value.split("\n").at(-1)?.length ?? 0) + 1,
    }),
    getLanguageId: () => "plaintext",
    isDisposed: () => documentDisposed,
    dispose: () => {
      documentDisposed = true;
    },
    findMatches: (query, _sr, isRegex, matchCase, _ws, captureMatches, limitResultCount) => {
      if (!query) return [];
      const flags = "g" + (matchCase ? "" : "i");
      let re: RegExp;
      try {
        re = new RegExp(isRegex ? query : escapeRegExp(query), flags);
      } catch {
        return [];
      }
      const results: EditorMatch[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(value)) !== null) {
        const pos = offsetToPos(m.index);
        results.push({
          range: {
            startLineNumber: pos.line,
            startColumn: pos.col,
            endLineNumber: pos.line,
            endColumn: pos.col + m[0].length,
          },
          matches: captureMatches ? [...m] : undefined,
        });
        if (m.index === re.lastIndex) re.lastIndex++;
        if (typeof limitResultCount === "number" && results.length >= limitResultCount) break;
      }
      return results;
    },
    onDidChangeContent: (fn) => {
      contentListeners.push(fn);
      return {
        dispose: () => {
          const i = contentListeners.indexOf(fn);
          if (i >= 0) contentListeners.splice(i, 1);
        },
      };
    },
    getLineCount: () => value.split("\n").length,
  };

  const getSelection = () =>
    selection
      ? {
          ...selection,
          isEmpty: () =>
            selection !== null &&
            selection.startLineNumber === selection.endLineNumber &&
            selection.startColumn === selection.endColumn,
        }
      : null;

  // 同一编辑器实例上换绑文档（切换工作区）时会触发 onDidChangeDocument
  let currentDocument: MockDocument = document;
  const documentChangeListeners: Array<() => void> = [];

  // editorImpl 保留真实签名（便于内部调用），editor 对外暴露通用编辑器接口
  const editorImpl = {
    getDocument: () => currentDocument,
    getSelection,
    /**
     * 模拟编辑器实例释放后调用 setDocument 会访问已释放对象并抛异常
     * （编辑器生命周期 bug 的崩溃路径）。注意本 mock 不支持 setDocument(null)，
     * 需要「编辑器被置空」的场景请显式扩展这里，不要依赖静默忽略。
     */
    setDocument: (next: EditorDocument | null) => {
      if (editorDisposed) throw new Error("编辑器实例已释放（模拟生命周期崩溃）");
      if (!next || next === currentDocument) return;
      currentDocument = next as MockDocument;
      documentChangeListeners.forEach((fn) => fn());
    },
    onDidChangeDocument: (fn: () => void) => {
      documentChangeListeners.push(fn);
      return {
        dispose: () => {
          const i = documentChangeListeners.indexOf(fn);
          if (i >= 0) documentChangeListeners.splice(i, 1);
        },
      };
    },
    onDidFocusEditorText: () => ({ dispose: () => {} }),
    onDidChangeCursorPosition: () => ({ dispose: () => {} }),
    addCommand: () => {},
    addAction: () => {},
    getTargetAtClientPoint: () => null,
    executeEdits: (source: string, edits: Array<{ range: MockRange; text: string }>) => {
      editsLog.push({ source, edits });
      // 从后往前应用，保证多编辑的正确性
      const sorted = [...edits].sort(
        (a, b) =>
          posToOffset(b.range.startLineNumber, b.range.startColumn) -
          posToOffset(a.range.startLineNumber, a.range.startColumn),
      );
      for (const e of sorted) applyEdit(e.range, e.text);
      return true;
    },
    createDecorationsCollection: () => ({ set: () => {}, clear: () => {} }),
    revealRangeInCenter: () => {},
    setPosition: () => {},
    getPosition: () => ({ lineNumber: 1, column: 1 }),
    focus: () => {},
    trigger: () => false,
    // 测试辅助：模拟组件卸载时 dispose 实例
    _markDisposed: () => {
      editorDisposed = true;
    },
  };
  const editor = editorImpl as unknown as EditorInstance;

  return {
    editor,
    document,
    swapDocument: (next: MockDocument) => {
      if (!next) throw new Error("swapDocument 需要文档引用");
      editorImpl.setDocument(next);
    },
    currentDocument: () => currentDocument,
    editsLog,
    listenerCount: () => contentListeners.length,
    // 读写统一走当前挂载的文档：换绑后与真实编辑器行为一致
    getValue: () => currentDocument.getValue(),
    setValue: (v) => currentDocument.setValue(v),
  };
}
