import { defineComponent, h, onMounted } from "vue";
import { createMockEditor, type MockEditor } from "./mockEditor";

/**
 * CodeMirrorEditor.vue 的测试替身：
 * 挂载时用 mockEditor 创建假编辑器并 emit mount，内容变化 emit document-change。
 * 各组件测试通过 vi.mock("@/components/shared/CodeMirrorEditor.vue", () => ({ default: codeMirrorEditorStub }))
 * 替换真实组件，避免 jsdom 创建完整的 CodeMirror 布局实例。
 */
export const codeMirrorEditorStub = defineComponent({
  name: "CodeMirrorEditorStub",
  props: {
    document: { type: Object, default: null },
    theme: { type: String, default: "light" },
    options: { type: Object, default: undefined },
  },
  emits: ["mount", "document-change"],
  setup(props, { emit }) {
    let mock: MockEditor | null = null;
    onMounted(() => {
      const initial = (props.document as { getValue?: () => string } | null)?.getValue?.() ?? "";
      mock = createMockEditor(initial);
      mock.document.onDidChangeContent(() => {
        emit("document-change", mock?.getValue() ?? "", mock?.document ?? null);
      });
      emit("mount", mock.editor);
    });
    return () =>
      h("div", {
        class: "code-mirror-editor-stub",
        "data-testid": "code-mirror-editor-stub",
      });
  },
});

/** DiffEditor.vue 的测试替身（对比弹窗内使用） */
export const diffEditorStub = defineComponent({
  name: "DiffEditorStub",
  props: {
    original: { type: String, default: "" },
    modified: { type: String, default: "" },
  },
  render() {
    return h("div", { class: "diff-editor-stub", "data-testid": "diff-editor-stub" });
  },
});

/** 编辑行为的断言入口：通过 @mount 事件的 editor 参数拿到 mock（editor 上挂有编辑记录） */
export type { MockEditor } from "./mockEditor";
