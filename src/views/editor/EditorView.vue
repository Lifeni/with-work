<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type Component } from "vue";
import {
  AdjustmentsHorizontal,
  ArrowsLeftRight,
  ArrowsUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Copy,
  FileDiff,
  FileText,
  Filter,
  Inbox,
  ListNumbers,
  Search,
  Trash,
} from "@vicons/tabler";
import CodeMirrorEditor from "@/components/shared/CodeMirrorEditor.vue";
import DiffEditor from "@/components/shared/DiffEditor.vue";
import FloatingEditorToolbar from "@/components/shared/FloatingEditorToolbar.vue";
import AppDialog from "@/components/ui/dialog.vue";
import Button from "@/components/ui/button.vue";
import FindReplacePanel from "@/views/editor/FindReplacePanel.vue";
import { useFileActions } from "@/views/editor/useFileActions";
import { detectLanguage } from "@/lib/detect";
import { setActiveEditor } from "@/lib/editorBridge";
import { EditorKeyCode, EditorKeyMod } from "@/lib/editor/keybindings";
import type { EditorDocument, EditorInstance, EditorOptions } from "@/lib/editor/types";
import { resolveEditorFontFamily } from "@/lib/editorFontFamily";
import { hasDragType } from "@/lib/drag";
import { usePointerResize } from "@/hooks/usePointerResize";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { readTextFile } from "@/lib/fileImport";
import { extractUniqueDifferences } from "@/lib/extractDifferences";
import { applyReplacementsResult } from "@/lib/replace";
import { sortAlphabetical } from "@/lib/sort";
import { splitLines } from "@/lib/split";
import { resolveTheme } from "@/lib/theme";
import { MAX_EDITOR_SPLIT, MIN_EDITOR_SPLIT } from "@/lib/settingsMigration";
import { cn, uid } from "@/lib/utils";
import {
  cleanupWorkspaceDocuments,
  findWorkspaceIdByDocument,
  getWorkspaceDocuments,
  resetWorkspaceDocuments,
} from "@/lib/workspaceDocuments";
import { useRulesStore } from "@/stores/rules";
import { useSettingsStore } from "@/stores/settings";
import { useStagingStore } from "@/stores/staging";
import { useStatusStore } from "@/stores/status";
import { useTemplatesStore } from "@/stores/templates";
import { useTextTemplatesStore } from "@/stores/textTemplates";
import { useToastStore } from "@/stores/toast";
import { useWorkspaceStore } from "@/stores/workspace";

type Side = "left" | "right";

/** 自绘拖拽（暂存区/模板卡片 → 编辑器）的事件载荷 */
type CardDropDetail = {
  kind: "staging" | "text-template" | "sort-template" | "rule";
  text: string;
  ruleId?: string;
  clientX?: number;
  clientY?: number;
};

function editCurrentText(editor: EditorInstance, transform: (text: string) => string) {
  const document = editor.getDocument();
  if (!document) return;
  const selection = editor.getSelection();
  const range = selection && !selection.isEmpty() ? selection : document.getFullRange();
  const input = document.getValueInRange(range);
  const output = transform(input);
  if (output !== input) editor.executeEdits("ww-shortcut", [{ range, text: output }]);
  editor.focus();
}

function transformLines(text: string, transform: (lines: string[]) => string[]): string {
  return transform(text.split(/\r\n?|\n/)).join("\n");
}

/** 额外快捷键；基础多光标与行移动由 CodeMirror defaultKeymap 提供 */
const EXTRA_KEYBINDINGS: Array<{
  id: string;
  label: string;
  keybinding: number;
  run: (editor: EditorInstance) => void;
}> = [
  {
    id: "ww.transform-uppercase",
    label: "转换为大写",
    keybinding: EditorKeyMod.CtrlCmd | EditorKeyMod.Shift | EditorKeyCode.KeyU,
    run: (editor) => editCurrentText(editor, (text) => text.toUpperCase()),
  },
  {
    id: "ww.sort-lines-asc",
    label: "升序排序行",
    keybinding: EditorKeyMod.CtrlCmd | EditorKeyMod.Shift | EditorKeyCode.KeyJ,
    run: (editor) =>
      editCurrentText(editor, (text) =>
        transformLines(text, (lines) => sortAlphabetical(lines, "asc")),
      ),
  },
  {
    id: "ww.sort-lines-desc",
    label: "降序排序行",
    keybinding: EditorKeyMod.CtrlCmd | EditorKeyMod.Alt | EditorKeyCode.KeyJ,
    run: (editor) =>
      editCurrentText(editor, (text) =>
        transformLines(text, (lines) => sortAlphabetical(lines, "desc")),
      ),
  },
  {
    id: "ww.remove-duplicate-lines",
    label: "删除重复行",
    keybinding: EditorKeyMod.CtrlCmd | EditorKeyMod.Alt | EditorKeyCode.KeyR,
    run: (editor) =>
      editCurrentText(editor, (text) => transformLines(text, (lines) => [...new Set(lines)])),
  },
  {
    id: "ww.trim-trailing-whitespace",
    label: "修剪行尾空格",
    keybinding: EditorKeyMod.CtrlCmd | EditorKeyMod.Shift | EditorKeyCode.KeyT,
    run: (editor) => editCurrentText(editor, (text) => text.replace(/[ \t]+$/gm, "")),
  },
];

const wsStore = useWorkspaceStore();
const settingsStore = useSettingsStore();
const statusStore = useStatusStore();
const toast = useToastStore().push;
const { saveFocused, saveFocusedAs } = useFileActions();
const isMobileLayout = useMobileLayout();

const ws = computed(() => wsStore.workspaces.find((w) => w.id === wsStore.activeId));
const left = computed(() => ws.value?.left ?? "");
const right = computed(() => ws.value?.right ?? "");

const leftDocument = computed(() =>
  ws.value ? (getWorkspaceDocuments(ws.value.id)?.left ?? null) : null,
);
const rightDocument = computed(() =>
  ws.value ? (getWorkspaceDocuments(ws.value.id)?.right ?? null) : null,
);

const leftEditor = ref<EditorInstance | null>(null);
const rightEditor = ref<EditorInstance | null>(null);
const focused = ref<Side>("left");
// 对比弹窗：手动打开，不影响两个编辑器的位置与状态
const diffOpen = ref(false);
const panelRef = ref<InstanceType<typeof FindReplacePanel> | null>(null);
const editorAreaRef = ref<HTMLDivElement | null>(null);

const theme = computed<string>(() => resolveTheme(settingsStore.theme));

const baseEditorOptions = computed<EditorOptions>(() => ({
  fontSize: settingsStore.fontSize,
  fontFamily: resolveEditorFontFamily(settingsStore.editorFontFamily),
  wordWrap: settingsStore.wordWrap,
}));
const leftEditorOptions = computed<EditorOptions>(() => ({
  ...baseEditorOptions.value,
  ariaLabel: "左侧编辑器",
}));
const rightEditorOptions = computed<EditorOptions>(() => ({
  ...baseEditorOptions.value,
  ariaLabel: "右侧编辑器",
}));
const leftLanguage = computed(() => detectLanguage(left.value));
const rightLanguage = computed(() => detectLanguage(right.value));

function mountEditor(ed: EditorInstance, side: Side) {
  if (side === "left") leftEditor.value = ed;
  else rightEditor.value = ed;
  // 初次挂载时只登记与当前高亮侧一致的编辑器；焦点事件随后会正常切换。
  if (side === focused.value) setActiveEditor(ed);
  ed.onDidFocusEditorText(() => {
    focused.value = side;
    setActiveEditor(ed);
  });
  ed.onDidChangeCursorPosition((e) =>
    statusStore.setCursor(e.position.lineNumber, e.position.column),
  );
  ed.addCommand(EditorKeyMod.CtrlCmd | EditorKeyCode.KeyF, () => panelRef.value?.open());
  ed.addCommand(EditorKeyMod.CtrlCmd | EditorKeyCode.KeyH, () => panelRef.value?.open());
  // Ctrl+S：绑定原文件时直接写回，否则下载；Ctrl+Shift+S 走系统“另存为”
  ed.addCommand(EditorKeyMod.CtrlCmd | EditorKeyCode.KeyS, () => void saveFocused());
  ed.addCommand(
    EditorKeyMod.CtrlCmd | EditorKeyMod.Shift | EditorKeyCode.KeyS,
    () => void saveFocusedAs(focused.value),
  );
  for (const { id, label, keybinding, run } of EXTRA_KEYBINDINGS) {
    ed.addAction({
      id,
      label,
      keybindings: [keybinding],
      run: () => run(ed),
    });
  }
}

const handleSaveRequest = () => void saveFocused();
const handleSaveAsRequest = () => void saveFocusedAs(focused.value);

onMounted(() => {
  window.addEventListener("ww-save-text-file", handleSaveRequest);
  window.addEventListener("ww-save-text-file-as", handleSaveAsRequest);
});

// 卸载时注销全局编辑器引用（全局工具会回退到直接读写工作区内容）
onUnmounted(() => {
  window.removeEventListener("ww-save-text-file", handleSaveRequest);
  window.removeEventListener("ww-save-text-file-as", handleSaveAsRequest);
  setActiveEditor(null);
});

// 备份整体导入等 replaceAll 操作会复用相同 ID；先解除当前挂载并销毁全部旧文档，
// 避免旧内容或导入前的撤销栈重新写回新工作区。
watch(
  () => wsStore.replaceGeneration,
  () => {
    leftEditor.value?.setDocument(null);
    rightEditor.value?.setDocument(null);
    resetWorkspaceDocuments();
  },
);

// 无工作区时（全部删除）：清空编辑器引用，避免对已释放实例调用 setDocument 崩溃
watch(
  () => wsStore.workspaces.length,
  (n) => {
    if (n === 0) {
      leftEditor.value = null;
      rightEditor.value = null;
      setActiveEditor(null);
    }
    // 工作区被删除时清理对应文档（防内存泄漏）
    const ids = new Set(wsStore.workspaces.map((w) => w.id));
    cleanupWorkspaceDocuments(ids);
  },
  { immediate: true },
);

// store 内容变化（交换/复制到另一侧/备份导入等直接改 store 的操作）时同步到文档，
// 保证文档与 store 一致（否则切回工作区时会显示陈旧内容）；executeEdits 保留可撤销。
// 仅当编辑器当前挂载的文档正是目标工作区文档时才同步，避免换绑滞后窗口串写。
watch([left, right], () => {
  const wsId = ws.value?.id;
  const target = wsId ? getWorkspaceDocuments(wsId) : null;
  const mountedLeft = leftEditor.value?.getDocument();
  if (
    leftEditor.value &&
    target &&
    mountedLeft === target.left &&
    mountedLeft.getValue() !== left.value
  ) {
    leftEditor.value.executeEdits("ww-sync", [
      { range: mountedLeft.getFullRange(), text: left.value },
    ]);
  }
  const mountedRight = rightEditor.value?.getDocument();
  if (
    rightEditor.value &&
    target &&
    mountedRight === target.right &&
    mountedRight.getValue() !== right.value
  ) {
    rightEditor.value.executeEdits("ww-sync", [
      { range: mountedRight.getFullRange(), text: right.value },
    ]);
  }
});

// 查找替换与列表工具的目标：当前聚焦的编辑器（边框高亮者）
const focusedEditor = computed(() =>
  focused.value === "left" ? leftEditor.value : rightEditor.value,
);

const copyLeftToRight = () => wsStore.setRight(ws.value!.id, left.value);
const copyRightToLeft = () => wsStore.setLeft(ws.value!.id, right.value);

/** 复制聚焦编辑器的全部内容到剪贴板 */
async function copyFocusedContent() {
  const text = focused.value === "left" ? left.value : right.value;
  if (!text) {
    toast("该编辑器没有可复制的内容");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("已复制聚焦编辑器全部内容");
  } catch {
    toast("无法写入剪贴板（浏览器可能未授权）");
  }
}

/** 从剪贴板读取文本，粘贴到聚焦编辑器（选区替换，无选区插入光标处） */
async function pasteToFocused() {
  const ed = focusedEditor.value;
  const document = ed?.getDocument();
  if (!ed || !document) {
    toast("没有可粘贴的编辑器");
    return;
  }
  try {
    const text = await navigator.clipboard.readText();
    if (!text) {
      toast("剪贴板为空");
      return;
    }
    const sel = ed.getSelection();
    const range = sel && !sel.isEmpty() ? sel : getInsertRangeAtCursor(ed);
    ed.executeEdits("ww-paste", [{ range, text }]);
    ed.focus();
    toast("已粘贴到聚焦编辑器（Ctrl+Z 可撤销）");
  } catch {
    toast("无法读取剪贴板（浏览器可能未授权）");
  }
}

/** 清空聚焦编辑器（可 Ctrl+Z 撤销） */
function clearFocusedContent() {
  const ed = focusedEditor.value;
  const document = ed?.getDocument();
  if (!ed || !document) {
    toast("没有可清空的编辑器");
    return;
  }
  ed.executeEdits("ww-clear", [{ range: document.getFullRange(), text: "" }]);
  ed.focus();
  toast("已清空聚焦编辑器（Ctrl+Z 可撤销）");
}

/** 原地保留两侧各自独有的行，用于对比后去重 */
function extractEditorDifferences() {
  const current = ws.value;
  if (!current) {
    toast("没有可处理的工作区");
    return;
  }
  const result = extractUniqueDifferences(left.value, right.value);
  if (!result.left && !result.right) {
    toast("两侧没有独有差异");
    return;
  }
  if (!result.hasDuplicates) {
    toast("两侧已是各自独有内容，无需提取");
    return;
  }
  wsStore.setLeft(current.id, result.left);
  wsStore.setRight(current.id, result.right);
  focusedEditor.value?.focus();
  toast("已提取两侧独有差异（两侧可分别 Ctrl+Z 撤销）");
}

/** 拖拽悬停（捕获阶段，先于 CodeMirror 内部处理）：允许规则/文本拖入 */
function handleEditorDragOver(e: DragEvent) {
  const dt = e.dataTransfer;
  if (!dt) return;
  if (hasDragType(dt.types, "Files")) {
    e.preventDefault();
    e.stopPropagation();
    dt.dropEffect = "copy";
    return;
  }
  if (
    hasDragType(dt.types, "application/x-with-work-rule") ||
    hasDragType(dt.types, "text/plain")
  ) {
    e.preventDefault();
    e.stopPropagation();
    dt.dropEffect = "copy";
  }
}

/** 光标处的零长度范围；没有光标时退化到文首，避免误把全文当成插入范围 */
function getInsertRangeAtCursor(ed: EditorInstance) {
  const pos = ed.getPosition() ?? { lineNumber: 1, column: 1 };
  return {
    startLineNumber: pos.lineNumber,
    startColumn: pos.column,
    endLineNumber: pos.lineNumber,
    endColumn: pos.column,
  };
}

/** 规则拖入：按规则对编辑器全文执行替换（可撤销） */
function applyRuleDrop(ed: EditorInstance, ruleId: string) {
  const rule = useRulesStore().rules.find((x) => x.id === ruleId);
  const document = ed.getDocument();
  if (!rule || !document) return;
  const text = document.getValue();
  const result = applyReplacementsResult(
    text,
    rule.find,
    rule.replace,
    rule.isRegex,
    rule.matchCase,
  );
  if (!result.ok) {
    toast(result.error);
    return;
  }
  ed.executeEdits("ww-rule-drop", [{ range: document.getFullRange(), text: result.text }]);
  ed.focus();
  toast(`已按规则「${rule.name}」替换`);
}

/** 文本拖入：落点插入纯文本（优先坐标 API，退化到光标处，$0 原样保留） */
function applyTextDrop(ed: EditorInstance, text: string, clientX: number, clientY: number) {
  if (!text) return;
  // 优先用编辑器坐标 API 获取落点；异常（返回 null）时退化到当前光标 / 文首，保证拖拽可用
  const target =
    typeof ed.getTargetAtClientPoint === "function"
      ? ed.getTargetAtClientPoint(clientX, clientY)
      : null;
  const pos = target?.position ?? ed.getPosition() ?? { lineNumber: 1, column: 1 };
  if (target?.position == null) {
    toast("已插入到光标处");
  }
  ed.executeEdits("ww-drop", [
    {
      range: {
        startLineNumber: pos.lineNumber,
        startColumn: pos.column,
        endLineNumber: pos.lineNumber,
        endColumn: pos.column,
      },
      text,
    },
  ]);
  ed.focus();
}

/** 拖拽放下：规则拖入 → 按规则替换；普通文本拖入 → 落点插入纯文本 */
async function handleEditorDrop(e: DragEvent, side: Side) {
  const dt = e.dataTransfer;
  if (!dt) return;
  e.preventDefault();
  e.stopPropagation();
  const ed = side === "left" ? leftEditor.value : rightEditor.value;
  if (!ed) return;
  const dropDocument = ed.getDocument();
  if (!dropDocument) return;

  if (hasDragType(dt.types, "Files")) {
    const file = dt.files?.[0];
    if (!file) return;
    const result = await readTextFile(file);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    if (!result.text.trim()) {
      toast(`文件「${file.name}」为空`);
      return;
    }
    // 文件读取期间用户可能已切换工作区；不要把内容插到新的文档。
    if (ed.getDocument() !== dropDocument) {
      toast("工作区已切换，已取消插入文件");
      return;
    }
    applyTextDrop(ed, result.text, e.clientX, e.clientY);
    toast(`已插入文件「${file.name}」`);
    return;
  }

  // 替换规则拖入：按规则对编辑器全部内容执行替换（可撤销）
  if (hasDragType(dt.types, "application/x-with-work-rule")) {
    applyRuleDrop(ed, dt.getData("application/x-with-work-rule"));
    return;
  }

  // 普通文本拖入：落点插入纯文本
  applyTextDrop(ed, dt.getData("text/plain") ?? "", e.clientX, e.clientY);
}

/** 自绘拖拽（暂存区/模板卡片 → 编辑器）：由卡片 dispatch 的 ww-card-drop 事件驱动 */
function handleCardDrop(e: Event) {
  const wrapper = e.target as HTMLElement;
  const side = wrapper.dataset.wwEditor as Side | undefined;
  const ed = side === "left" ? leftEditor.value : side === "right" ? rightEditor.value : null;
  const detail = (e as CustomEvent<CardDropDetail>).detail;
  if (!ed || !detail) return;
  if (detail.kind === "rule" && detail.ruleId) {
    applyRuleDrop(ed, detail.ruleId);
  } else {
    applyTextDrop(ed, detail.text, detail.clientX ?? 0, detail.clientY ?? 0);
  }
}

/** 把聚焦编辑器内容（选区优先）导出到暂存区 / 模板 */
function importFromFocused(target: "staging" | "text-template" | "sort-template") {
  const ed = focusedEditor.value;
  const document = ed?.getDocument();
  const sel = ed?.getSelection();
  const text =
    ed && document && sel && !sel.isEmpty()
      ? document.getValueInRange(sel)
      : focused.value === "left"
        ? left.value
        : right.value;
  if (!text.trim()) {
    toast("该编辑器没有可导出的文本");
    return;
  }
  const name = text.length > 12 ? `${text.slice(0, 12)}…` : text;
  if (target === "staging") {
    useStagingStore().add(text);
    toast("已导入到暂存区");
  } else if (target === "text-template") {
    useTextTemplatesStore().addTemplate({ id: uid(), name, text, group: undefined });
    toast(`已保存为文本模板「${name}」`);
  } else {
    const items = splitLines(text);
    if (items.length === 0) {
      toast("该编辑器没有可导出的行内容");
      return;
    }
    const sortName = items[0].length > 12 ? `${items[0].slice(0, 12)}…` : items[0];
    useTemplatesStore().addTemplate({
      id: uid(),
      name: sortName,
      items,
      group: undefined,
    });
    toast(`已保存为排序模板「${sortName}」`);
  }
}

// 左右宽度比例（可拖动，记忆在设置中；增量式避免按下时突跳）
const split = computed(() => settingsStore.editorSplit ?? 0.5);
const SPLIT_KEYBOARD_STEP = 0.02;

function setEditorSplit(ratio: number) {
  settingsStore.setEditorSplit(Math.min(MAX_EDITOR_SPLIT, Math.max(MIN_EDITOR_SPLIT, ratio)));
}

function handleSplitKeydown(event: KeyboardEvent) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const step = event.shiftKey ? 0.1 : SPLIT_KEYBOARD_STEP;
  setEditorSplit(split.value + (event.key === "ArrowRight" ? step : -step));
}

let startRatio = 0;
const splitResize = usePointerResize({
  onStart: () => {
    startRatio = split.value;
  },
  onMove: (dx) => {
    const rect = editorAreaRef.value?.getBoundingClientRect();
    if (!rect) return;
    setEditorSplit(startRatio + dx / rect.width);
  },
});

function startSplitResize(e: PointerEvent) {
  splitResize.start(e);
}

/** 编辑器内容变化：写入 store（文档变化事件，工作区切换/撤销重做同样触发） */
function handleDocumentChange(side: Side, value: string, document: EditorDocument | null) {
  // 换绑滞后窗口内编辑器可能仍挂着其他工作区文档：按文档归属写入它的工作区，
  // 避免把旧内容串进当前激活的工作区；非缓存文档（如测试替身）回落当前激活。
  const wsId = (document ? findWorkspaceIdByDocument(document) : null) ?? ws.value?.id;
  if (!wsId) return;
  if (side === "left") wsStore.setLeft(wsId, value);
  else wsStore.setRight(wsId, value);
}

function showMobileSide(side: Side) {
  focused.value = side;
  const editorInstance = side === "left" ? leftEditor.value : rightEditor.value;
  setActiveEditor(editorInstance);
  void nextTick(() => editorInstance?.focus());
}

function handleMobilePaneKeydown(event: KeyboardEvent, side: Side) {
  if (
    event.key !== "ArrowLeft" &&
    event.key !== "ArrowRight" &&
    event.key !== "Home" &&
    event.key !== "End"
  ) {
    return;
  }
  event.preventDefault();
  const next: Side =
    event.key === "Home"
      ? "left"
      : event.key === "End"
        ? "right"
        : side === "left"
          ? "right"
          : "left";
  focused.value = next;
  setActiveEditor(next === "left" ? leftEditor.value : rightEditor.value);
  void nextTick(() => document.getElementById(`ww-editor-tab-${next}`)?.focus());
}

type MobileEditorAction = {
  title: string;
  description?: string;
  icon: Component;
  run: () => void | Promise<void>;
  tone?: "destructive";
  deferUntilClosed?: boolean;
};

const mobileActionsOpen = ref(false);
const pendingMobileAction = ref<MobileEditorAction | null>(null);
let mobileActionTimer: number | null = null;
const mobileActionGroups = computed<Array<{ label: string; actions: MobileEditorAction[] }>>(() => [
  {
    label: "内容",
    actions: [
      {
        title: "复制当前栏全部内容",
        description: "把当前高亮编辑器的内容复制到剪贴板",
        icon: Copy,
        run: copyFocusedContent,
      },
      {
        title: "从剪贴板粘贴",
        description: "粘贴到当前栏（可撤销）",
        icon: ClipboardCheck,
        run: pasteToFocused,
      },
      {
        title: "清空当前栏",
        description: "清空当前高亮的编辑器",
        icon: Trash,
        run: clearFocusedContent,
        tone: "destructive",
      },
    ],
  },
  {
    label: "双栏",
    actions: [
      {
        title: "交换左右内容",
        description: "左右两栏的内容互换",
        icon: ArrowsLeftRight,
        run: () => {
          if (ws.value) wsStore.swapSides(ws.value.id);
        },
      },
      { title: "左栏复制到右栏", icon: ChevronRight, run: copyLeftToRight },
      { title: "右栏复制到左栏", icon: ChevronLeft, run: copyRightToLeft },
      {
        title: "提取差异",
        description: "保留两侧各自独有的行",
        icon: Filter,
        run: extractEditorDifferences,
      },
      {
        title: "对比模式",
        description: "并排查看左右两栏的差异",
        icon: FileDiff,
        run: () => {
          diffOpen.value = true;
        },
        deferUntilClosed: true,
      },
    ],
  },
  {
    label: "保存到",
    actions: [
      { title: "暂存区", icon: Inbox, run: () => importFromFocused("staging") },
      { title: "文本模板", icon: FileText, run: () => importFromFocused("text-template") },
      { title: "排序模板", icon: ListNumbers, run: () => importFromFocused("sort-template") },
    ],
  },
]);

function openFindTools() {
  panelRef.value?.open();
}

function runMobileAction(action: MobileEditorAction) {
  if (action.deferUntilClosed) {
    pendingMobileAction.value = action;
    mobileActionsOpen.value = false;
    if (mobileActionTimer !== null) window.clearTimeout(mobileActionTimer);
    mobileActionTimer = window.setTimeout(() => {
      mobileActionTimer = null;
      if (pendingMobileAction.value === action) handleMobileActionsAfterLeave();
    }, 320);
    return;
  }
  mobileActionsOpen.value = false;
  void nextTick(() => action.run());
}

function handleMobileActionsAfterLeave() {
  if (mobileActionTimer !== null) {
    window.clearTimeout(mobileActionTimer);
    mobileActionTimer = null;
  }
  const action = pendingMobileAction.value;
  pendingMobileAction.value = null;
  if (action) void nextTick(() => action.run());
}

onUnmounted(() => {
  if (mobileActionTimer !== null) {
    window.clearTimeout(mobileActionTimer);
    mobileActionTimer = null;
  }
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div
      v-if="isMobileLayout"
      class="flex h-11 shrink-0 items-center gap-2 border-b border-border/60 bg-card/95 px-2.5 backdrop-blur"
    >
      <div role="tablist" aria-label="编辑器切换" class="ww-segmented shrink-0">
        <button
          v-for="side in ['left', 'right'] as const"
          :id="`ww-editor-tab-${side}`"
          :key="side"
          type="button"
          role="tab"
          :aria-selected="focused === side"
          :aria-controls="`ww-editor-pane-${side}`"
          :tabindex="focused === side ? 0 : -1"
          class="ww-segmented-item h-8 min-w-10 px-2.5 text-xs"
          @click="showMobileSide(side)"
          @keydown="handleMobilePaneKeydown($event, side)"
        >
          {{ side === "left" ? "左栏" : "右栏" }}
        </button>
      </div>
      <div class="ml-auto flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label="查找"
          title="查找"
          class="flex h-8 items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted"
          @click="openFindTools"
        >
          <Search class="size-3.5" aria-hidden="true" />
          查找
        </button>
        <button
          type="button"
          aria-label="操作"
          title="操作"
          class="flex h-8 items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted"
          @click="mobileActionsOpen = true"
        >
          <AdjustmentsHorizontal class="size-3.5" aria-hidden="true" />
          操作
        </button>
      </div>
    </div>

    <!-- 顶部工具面板：查找替换 + 分割 + 排序规则（单卡片） -->
    <div :class="isMobileLayout ? '' : 'shrink-0 px-2 pt-2'">
      <FindReplacePanel ref="panelRef" :focused-editor="focusedEditor" />
    </div>

    <!-- 双编辑器区（窄屏纵向堆叠，宽屏左右并排） -->
    <div
      ref="editorAreaRef"
      :class="
        isMobileLayout
          ? 'relative min-h-0 flex-1 bg-muted/30'
          : 'flex min-h-0 flex-1 flex-col gap-1.5 p-2 lg:flex-row'
      "
    >
      <div
        data-ww-editor="left"
        :id="isMobileLayout ? 'ww-editor-pane-left' : undefined"
        :role="isMobileLayout ? 'tabpanel' : undefined"
        :aria-labelledby="isMobileLayout ? 'ww-editor-tab-left' : undefined"
        :aria-hidden="isMobileLayout && focused !== 'left' ? 'true' : undefined"
        :style="{ '--ww-split': split }"
        :class="
          isMobileLayout
            ? cn(
                'absolute inset-2 flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-shadow',
                focused === 'left' ? 'visible z-10' : 'invisible pointer-events-none',
              )
            : cn(
                'relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-md transition-shadow lg:min-w-0 lg:flex-[0_0_calc(var(--ww-split)*100%-18px)]',
                focused === 'left' ? 'ring-2 ring-primary/70' : 'ring-1 ring-border',
              )
        "
        @dragover.capture="handleEditorDragOver"
        @drop.capture="(e: DragEvent) => handleEditorDrop(e, 'left')"
        @ww-card-drop="handleCardDrop"
      >
        <CodeMirrorEditor
          :document="leftDocument"
          :theme="theme"
          :options="leftEditorOptions"
          @mount="(ed: EditorInstance) => mountEditor(ed, 'left')"
          @document-change="
            (v: string, doc: EditorDocument | null) => handleDocumentChange('left', v, doc)
          "
        />
        <FloatingEditorToolbar v-if="focused === 'left'" />
      </div>

      <!-- 中间操作区：交换 / 复制 / 导出等（按钮组整体居中对齐） -->
      <div
        v-if="!isMobileLayout"
        role="toolbar"
        aria-label="编辑器操作"
        class="relative flex shrink-0 flex-wrap items-center justify-center gap-1.5 self-center rounded-lg border border-border bg-card p-1 lg:w-10 lg:flex-col"
      >
        <div
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          aria-label="调节左右编辑器宽度"
          :aria-valuemin="Math.round(MIN_EDITOR_SPLIT * 100)"
          :aria-valuemax="Math.round(MAX_EDITOR_SPLIT * 100)"
          :aria-valuenow="Math.round(split * 100)"
          @keydown="handleSplitKeydown"
          class="absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-ew-resize touch-none select-none rounded bg-transparent hover:bg-primary/25 lg:block"
          title="拖动调节左右宽度"
          @pointerdown="startSplitResize"
        />
        <div
          aria-hidden="true"
          class="absolute inset-y-0 -right-1.5 z-10 hidden w-3 cursor-ew-resize touch-none select-none rounded bg-transparent hover:bg-primary/25 lg:block"
          @pointerdown="startSplitResize"
        />
        <Button
          variant="ghost"
          size="icon-sm"
          title="复制聚焦编辑器全部内容"
          @click="copyFocusedContent"
        >
          <Copy />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="从剪贴板粘贴到聚焦编辑器"
          @click="pasteToFocused"
        >
          <ClipboardCheck />
        </Button>
        <Button variant="ghost" size="icon-sm" title="提取差异" @click="extractEditorDifferences">
          <Filter />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          :title="diffOpen ? '对比弹窗已打开' : '进入对比模式'"
          @click="diffOpen = true"
          :active="diffOpen"
        >
          <FileDiff />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="交换左右编辑器内容"
          @click="wsStore.swapSides(ws!.id)"
        >
          <!-- 窄屏上下堆叠时用上下交换图标，宽屏左右并排用左右交换图标 -->
          <ArrowsUpDown class="lg:hidden" />
          <ArrowsLeftRight class="hidden lg:block" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="复制左编辑器到右编辑器"
          @click="copyLeftToRight"
        >
          <ChevronDown class="lg:hidden" />
          <ChevronRight class="hidden lg:block" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="复制右编辑器到左编辑器"
          @click="copyRightToLeft"
        >
          <ChevronUp class="lg:hidden" />
          <ChevronLeft class="hidden lg:block" />
        </Button>

        <!-- 导出聚焦编辑器（选区优先）到暂存区 / 模板 -->
        <Button
          variant="ghost"
          size="icon-sm"
          title="聚焦编辑器 → 暂存区"
          @click="importFromFocused('staging')"
        >
          <Inbox />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="聚焦编辑器 → 文本模板"
          @click="importFromFocused('text-template')"
        >
          <FileText />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="聚焦编辑器 → 排序模板"
          @click="importFromFocused('sort-template')"
        >
          <ListNumbers />
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          title="清空聚焦编辑器"
          tone="destructive"
          @click="clearFocusedContent"
        >
          <Trash />
        </Button>
      </div>

      <div
        data-ww-editor="right"
        :id="isMobileLayout ? 'ww-editor-pane-right' : undefined"
        :role="isMobileLayout ? 'tabpanel' : undefined"
        :aria-labelledby="isMobileLayout ? 'ww-editor-tab-right' : undefined"
        :aria-hidden="isMobileLayout && focused !== 'right' ? 'true' : undefined"
        :class="
          isMobileLayout
            ? cn(
                'absolute inset-2 flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-shadow',
                focused === 'right' ? 'visible z-10' : 'invisible pointer-events-none',
              )
            : cn(
                'relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-md transition-shadow lg:min-w-0',
                focused === 'right' ? 'ring-2 ring-primary/70' : 'ring-1 ring-border',
              )
        "
        @dragover.capture="handleEditorDragOver"
        @drop.capture="(e: DragEvent) => handleEditorDrop(e, 'right')"
        @ww-card-drop="handleCardDrop"
      >
        <CodeMirrorEditor
          :document="rightDocument"
          :theme="theme"
          :options="rightEditorOptions"
          @mount="(ed: EditorInstance) => mountEditor(ed, 'right')"
          @document-change="
            (v: string, doc: EditorDocument | null) => handleDocumentChange('right', v, doc)
          "
        />
        <FloatingEditorToolbar v-if="focused === 'right'" />
      </div>
    </div>

    <AppDialog
      v-if="isMobileLayout"
      :open="mobileActionsOpen"
      title="编辑操作"
      mobile-sheet
      @update:open="(v: boolean) => (mobileActionsOpen = v)"
      @after-leave="handleMobileActionsAfterLeave"
    >
      <div class="flex flex-col gap-3">
        <div
          v-for="group in mobileActionGroups"
          :key="group.label"
          role="group"
          :aria-label="group.label"
          class="flex flex-col gap-1.5"
        >
          <h3 class="ww-sheet-section-label">{{ group.label }}</h3>
          <div class="ww-sheet-group">
            <button
              v-for="action in group.actions"
              :key="action.title"
              type="button"
              class="ww-sheet-row"
              :class="action.tone === 'destructive' && 'ww-sheet-row--danger'"
              @click="runMobileAction(action)"
            >
              <component
                :is="action.icon"
                class="size-[18px] shrink-0"
                :class="action.tone === 'destructive' ? '' : 'text-muted-foreground'"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium">{{ action.title }}</span>
                <span v-if="action.description" class="mt-0.5 block text-xs text-muted-foreground">
                  {{ action.description }}
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </AppDialog>

    <!-- 对比弹窗：只读 DiffEditor，不影响下方双编辑器 -->
    <AppDialog
      :open="diffOpen"
      title="对比模式"
      content-class="max-w-5xl"
      mobile-fullscreen
      @update:open="(v: boolean) => (diffOpen = v)"
    >
      <div
        class="overflow-hidden rounded-md ring-1 ring-border"
        :class="isMobileLayout ? 'h-[calc(100dvh-9rem)]' : 'h-[65vh]'"
      >
        <DiffEditor
          :original="left"
          :modified="right"
          :original-language="leftLanguage"
          :modified-language="rightLanguage"
          :theme="theme"
          :options="baseEditorOptions"
        />
      </div>
    </AppDialog>
  </div>
</template>
