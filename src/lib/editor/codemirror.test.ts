import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  createCodeMirrorEditor,
  createEditorDocument,
  type CodeMirrorEditorAdapter,
} from "./codemirror";

describe("CodeMirror 文档", () => {
  it("保留文档原有换行符，外部写入统一转换为该换行符", () => {
    const document = createEditorDocument("甲\r\n乙", "plaintext");

    expect(document.getValue()).toBe("甲\r\n乙");
    expect(document.getFullRange()).toEqual({
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: 2,
      endColumn: 2,
    });
    expect(
      document.getValueInRange({
        startLineNumber: 1,
        startColumn: 2,
        endLineNumber: 2,
        endColumn: 1,
      }),
    ).toBe("\r\n");

    document.setValue("a\nb\nc");
    expect(document.getValue()).toBe("a\r\nb\r\nc");
    document.dispose();
  });

  it("混合换行符按首个换行符归一化，不把 CR 残留在正文行尾", () => {
    const document = createEditorDocument("a\nb\r\nc\r", "plaintext");

    expect(document.getValue()).toBe("a\nb\nc\n");
    expect(document.getFullRange()).toMatchObject({
      endLineNumber: 4,
      endColumn: 1,
    });
    document.dispose();
  });

  it("查找支持大小写、正则分组、限制数量与无效正则兜底", () => {
    const document = createEditorDocument("foo Foo\nfoobar", "plaintext");

    const insensitive = document.findMatches("foo", true, false, false, null, true, 10);
    expect(insensitive.map((match) => match.range)).toEqual([
      { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 4 },
      { startLineNumber: 1, startColumn: 5, endLineNumber: 1, endColumn: 8 },
      { startLineNumber: 2, startColumn: 1, endLineNumber: 2, endColumn: 4 },
    ]);

    const sensitive = document.findMatches("foo", true, false, true, null, false);
    expect(sensitive).toHaveLength(2);

    const regex = document.findMatches("(f)(o+)", true, true, true, null, true, 1);
    expect(regex).toHaveLength(1);
    expect(regex[0].matches).toEqual(["foo", "f", "oo"]);

    expect(document.findMatches("(", true, true, true, null, false)).toEqual([]);
    expect(document.findMatches("foo", true, false, true, null, false, 0)).toEqual([]);
    document.dispose();
  });

  it("内容变化后防抖识别语言，释放后不再更新", () => {
    vi.useFakeTimers();
    const document = createEditorDocument("", "plaintext");

    document.setValue('{"ok":true}');
    vi.advanceTimersByTime(349);
    expect(document.getLanguageId()).toBe("plaintext");
    vi.advanceTimersByTime(1);
    expect(document.getLanguageId()).toBe("json");

    document.setValue("const value = 1;");
    document.dispose();
    vi.advanceTimersByTime(350);
    expect(document.getLanguageId()).toBe("json");
    vi.useRealTimers();
  });
});

describe("CodeMirror 编辑器适配层", () => {
  let host: HTMLDivElement;
  let adapter: CodeMirrorEditorAdapter | null = null;

  beforeEach(() => {
    host = document.createElement("div");
    host.style.width = "320px";
    host.style.height = "200px";
    document.body.appendChild(host);
  });

  afterEach(() => {
    adapter?.destroy();
    adapter = null;
    host.remove();
  });

  it("同步编辑、选区变化与撤销重做事件", () => {
    const document = createEditorDocument("甲\n乙", "plaintext");
    const changes: Array<{ value: string; document: unknown }> = [];
    const cursors: number[] = [];
    adapter = createCodeMirrorEditor({
      host,
      document,
      onDocumentChange: (value, changedDocument) =>
        changes.push({ value, document: changedDocument }),
    });
    adapter.onDidChangeCursorPosition(({ position }) => cursors.push(position.lineNumber));

    expect(adapter.getPosition()).toEqual({ lineNumber: 1, column: 1 });
    adapter.setPosition({ lineNumber: 2, column: 2 });
    expect(adapter.getSelection()).toMatchObject({
      startLineNumber: 2,
      startColumn: 2,
      endLineNumber: 2,
      endColumn: 2,
    });
    expect(adapter.getSelection()?.isEmpty()).toBe(true);

    adapter.executeEdits("test", [
      {
        range: { startLineNumber: 2, startColumn: 2, endLineNumber: 2, endColumn: 2 },
        text: "!",
      },
    ]);
    expect(document.getValue()).toBe("甲\n乙!");
    expect(changes.at(-1)).toEqual({ value: "甲\n乙!", document });
    expect(cursors.at(-1)).toBe(2);

    expect(adapter.trigger("toolbar", "undo", null)).toBe(true);
    expect(document.getValue()).toBe("甲\n乙");
    expect(changes.at(-1)).toEqual({ value: "甲\n乙", document });

    expect(adapter.trigger("toolbar", "redo", null)).toBe(true);
    expect(document.getValue()).toBe("甲\n乙!");
    expect(adapter.trigger("toolbar", "unknown", null)).toBe(false);
  });

  it("外部多行插入按文档换行符写入", () => {
    const document = createEditorDocument("a\r\nb", "plaintext");
    adapter = createCodeMirrorEditor({ host, document });
    expect(
      adapter.view.state.facet(EditorView.clipboardInputFilter)[0]("x\ny", adapter.view.state),
    ).toBe("x\r\ny");

    adapter.executeEdits("test", [
      {
        range: { startLineNumber: 1, startColumn: 2, endLineNumber: 2, endColumn: 1 },
        text: "x\ny",
      },
    ]);

    expect(document.getValue()).toBe("ax\r\nyb");
  });

  it("换绑文档时保留各自撤销历史，并同步主题状态", () => {
    const first = createEditorDocument("A", "plaintext");
    const second = createEditorDocument("B", "plaintext");
    adapter = createCodeMirrorEditor({
      host,
      document: first,
      theme: "light",
      options: { ariaLabel: "左侧编辑器" },
    });
    expect(host.querySelector(".cm-content")?.getAttribute("aria-label")).toBe("左侧编辑器");
    expect(window.getComputedStyle(host.querySelector(".cm-gutters")!).fontSize).toBe("12px");

    adapter.executeEdits("test", [
      {
        range: { startLineNumber: 1, startColumn: 2, endLineNumber: 1, endColumn: 2 },
        text: "1",
      },
    ]);
    expect(first.getValue()).toBe("A1");

    adapter.setDocument(second);
    adapter.executeEdits("test", [
      {
        range: { startLineNumber: 1, startColumn: 2, endLineNumber: 1, endColumn: 2 },
        text: "2",
      },
    ]);
    expect(second.getValue()).toBe("B2");

    adapter.setDocument(first);
    expect(first.getValue()).toBe("A1");
    expect(adapter.trigger("toolbar", "undo", null)).toBe(true);
    expect(first.getValue()).toBe("A");
    expect(second.getValue()).toBe("B2");

    adapter.setTheme("dark");
    expect(adapter.view.state.facet(EditorView.darkTheme)).toBe(true);
    adapter.updateOptions({
      fontSize: 16,
      fontFamily: "monospace",
      wordWrap: false,
      ariaLabel: "新名称",
    });
    const editorElement = host.querySelector<HTMLElement>(".cm-editor");
    expect(editorElement).not.toBeNull();
    expect(window.getComputedStyle(editorElement!).fontSize).toBe("16px");
    expect(window.getComputedStyle(host.querySelector(".cm-gutters")!).fontSize).toBe("14px");
    expect(host.querySelector(".cm-content")?.getAttribute("aria-label")).toBe("新名称");
  });

  it("行号字号约为正文的 85%，下限 10px 且不超过正文", () => {
    const document = createEditorDocument("a", "plaintext");
    adapter = createCodeMirrorEditor({ host, document });
    const sizes: Array<[number, string]> = [
      [10, "10px"],
      [11, "10px"],
      [12, "10px"],
      [13, "11px"],
      [14, "12px"],
      [24, "20px"],
    ];

    for (const [fontSize, expected] of sizes) {
      adapter.updateOptions({ fontSize });
      expect(window.getComputedStyle(host.querySelector(".cm-gutters")!).fontSize).toBe(expected);
    }
  });

  it("同一行多光标执行上方插行时只插入一个空行", () => {
    const document = createEditorDocument("abc\ndef", "plaintext");
    adapter = createCodeMirrorEditor({ host, document });
    adapter.view.dispatch({
      selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(2)]),
    });

    adapter.view.contentDOM.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(document.getValue()).toBe("\nabc\ndef");
    expect(adapter.view.state.selection.ranges).toHaveLength(1);
    expect(adapter.view.state.selection.main.head).toBe(0);
  });

  it("使用 Alt/Option 点击追加多光标", () => {
    const document = createEditorDocument("hello", "plaintext");
    adapter = createCodeMirrorEditor({ host, document });
    const filters = adapter.view.state.facet(EditorView.clickAddsSelectionRange);

    expect(filters[0](new MouseEvent("mousedown", { altKey: true }))).toBe(true);
    expect(filters[0](new MouseEvent("mousedown", { ctrlKey: true }))).toBe(false);
  });

  it("查找装饰可设置并清空", () => {
    const document = createEditorDocument("hello", "plaintext");
    adapter = createCodeMirrorEditor({ host, document });
    const decorations = adapter.createDecorationsCollection();

    expect(() => {
      decorations.set([
        {
          range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 6 },
          options: { className: "ww-find-match" },
        },
      ]);
      decorations.clear();
    }).not.toThrow();
  });
});
