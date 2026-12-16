import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import EditorView from "@/views/editor/EditorView.vue";
import { resetStores } from "@/test/resetStores";
import { getWorkspaceDocuments } from "@/lib/workspaceDocuments";
import { useWorkspaceStore } from "@/stores/workspace";

const resetWorkspaceDocuments = vi.hoisted(() => vi.fn());

vi.mock("@/lib/workspaceDocuments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/workspaceDocuments")>();
  return {
    ...actual,
    resetWorkspaceDocuments: () => {
      resetWorkspaceDocuments();
      actual.resetWorkspaceDocuments();
    },
  };
});

vi.mock("@/components/shared/CodeMirrorEditor.vue", async () => {
  const { codeMirrorEditorStub } = await import("@/test/stubs");
  return { default: codeMirrorEditorStub };
});
vi.mock("@/components/shared/DiffEditor.vue", async () => {
  const { diffEditorStub } = await import("@/test/stubs");
  return { default: diffEditorStub };
});
vi.mock("@/views/editor/FindReplacePanel.vue", () => ({
  default: { name: "FindReplacePanelStub", template: "<div />" },
}));
vi.mock("@/components/shared/FloatingEditorToolbar.vue", () => ({
  default: { name: "FloatingEditorToolbarStub", template: "<div />" },
}));

beforeEach(() => {
  resetStores();
  resetWorkspaceDocuments.mockClear();
});

describe("EditorView 备份整体替换", () => {
  it("replaceAll 后销毁旧工作区文档，避免旧内容与撤销栈残留", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace("导入测试");
    store.setLeft(id, "旧内容");
    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    const oldPair = getWorkspaceDocuments(id)!;

    store.replaceAll([{ id, name: "导入测试", left: "新内容", right: "" }]);
    await nextTick();
    await nextTick();

    expect(resetWorkspaceDocuments).toHaveBeenCalledTimes(1);
    expect(oldPair.left.isDisposed()).toBe(true);
    expect(oldPair.right.isDisposed()).toBe(true);
    wrapper.unmount();
  });
});
