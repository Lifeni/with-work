import { getActiveEditor } from "./editorBridge";
import { useWorkspaceStore } from "@/stores/workspace";
import type { GlobalTool, ToolRunResult } from "@/tools/registry";

export interface ApplyToolResult {
  ok: boolean;
  message: string;
}

/** 获取工具的处理输入：有选区取选区文本，否则取聚焦编辑器全文（回退工作区左栏） */
export function getToolInput(): string {
  const editor = getActiveEditor();
  const document = editor?.getDocument();
  const selection = editor?.getSelection();
  if (editor && document) {
    if (selection && !selection.isEmpty()) return document.getValueInRange(selection);
    return document.getValue();
  }
  const wsStore = useWorkspaceStore();
  const ws = wsStore.workspaces.find((w) => w.id === wsStore.activeId);
  return ws?.left ?? "";
}

/** 执行工具：有选区替换选区，否则替换聚焦编辑器全文；编辑器内可 Ctrl+Z 撤销 */
export function applyTool(
  tool: GlobalTool,
  run: (input: string) => ToolRunResult,
): ApplyToolResult | null {
  const wsStore = useWorkspaceStore();
  const activeId = wsStore.activeId;
  if (!activeId) return null;

  const editor = getActiveEditor();
  const document = editor?.getDocument();
  const selection = editor?.getSelection();
  const hasSelection = !!editor && !!document && !!selection && !selection.isEmpty();
  const input = hasSelection
    ? (document as NonNullable<typeof document>).getValueInRange(
        selection as NonNullable<typeof selection>,
      )
    : editor && document
      ? document.getValue()
      : (wsStore.workspaces.find((w) => w.id === activeId)?.left ?? "");

  const result = run(input);
  if (!result.ok) return { ok: false, message: result.error };
  const output = result.text;
  if (input === output) {
    return { ok: true, message: `「${tool.name}」：内容没有变化` };
  }

  if (editor && document) {
    const range = hasSelection && selection ? selection : document.getFullRange();
    editor.executeEdits("ww-tool", [{ range, text: output }]);
    // 恢复焦点：点击悬浮工具栏按钮会使编辑器失焦，确保随后可直接 Ctrl+Z 撤销
    editor.focus();
  } else {
    wsStore.setLeft(activeId, output);
  }
  return { ok: true, message: `已执行「${tool.name}」，Ctrl+Z 可撤销` };
}
