import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import EditorView from "@/views/editor/EditorView.vue";
import { resetStores } from "@/test/resetStores";
import { getActiveEditor } from "@/lib/editorBridge";
import { useWorkspaceStore } from "@/stores/workspace";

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
});

/** 派发 drop 事件（jsdom 无 DragEvent，用 Event + defineProperty 注入 dataTransfer） */
function fireDrop(el: Element, text: string, source = "staging") {
  const dt = {
    types: ["text/plain", "application/x-with-work-source"],
    getData: (k: string) =>
      k === "text/plain" ? text : k === "application/x-with-work-source" ? source : "",
  };
  const ev = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(ev, "dataTransfer", { value: dt });
  el.dispatchEvent(ev);
}

describe("EditorView 拖入", () => {
  it("初始活动编辑器与左侧高亮保持一致", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "左侧内容");
    store.setRight(id, "右侧内容");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    expect(getActiveEditor()?.getDocument()?.getValue()).toBe("左侧内容");
    wrapper.unmount();
  });

  it("拖入文本文件会插入文件内容", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "原始内容");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    const stub = wrapper.get(".code-mirror-editor-stub");
    const zone = stub.element.parentElement!;
    const file = {
      name: "笔记.txt",
      size: 8,
      text: async () => "文件内容",
    };
    const dt = { types: ["Files"], files: [file], getData: () => "" };
    const ev = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "dataTransfer", { value: dt });
    zone.dispatchEvent(ev);

    await vi.waitFor(() => {
      expect(store.workspaces[0].left).toBe("文件内容原始内容");
    });
    wrapper.unmount();
  });

  it("无选区时从剪贴板粘贴会插入光标处而不是替换全文", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "原始内容");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    await wrapper.get('button[aria-label="从剪贴板粘贴到聚焦编辑器"]').trigger("click");
    await nextTick();
    await nextTick();

    expect(store.workspaces[0].left).toBe("mock-clipboard原始内容");
    wrapper.unmount();
  });

  it("复制失败时提示错误而不是误报成功", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "需要复制的内容");
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValueOnce(new Error("denied"));

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    await wrapper.get('button[aria-label="复制聚焦编辑器全部内容"]').trigger("click");

    const { useToastStore } = await import("@/stores/toast");
    await vi.waitFor(() => {
      expect(useToastStore().toasts.map((item) => item.message)).toContain(
        "无法写入剪贴板（浏览器可能未授权）",
      );
    });
    expect(useToastStore().toasts.map((item) => item.message)).not.toContain(
      "已复制聚焦编辑器全部内容",
    );

    writeText.mockRestore();
    wrapper.unmount();
  });

  it("普通文本拖入左编辑器并插入（落点坐标系不可用时退化到光标处）", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "原始内容\n第二行");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    // stub 渲染于左右两个容器内，取第一个（左编辑器）所在容器
    const stub = wrapper.get(".code-mirror-editor-stub");
    const zone = stub.element.parentElement!;
    fireDrop(zone, "拖入的文本");
    await nextTick();
    await nextTick();

    // mockEditor 的 getTargetAtClientPoint 返回 null → fallback 到光标处（1:1）插入
    expect(store.workspaces[0].left).toBe("拖入的文本原始内容\n第二行");
    wrapper.unmount();
  });

  it("规则拖入左编辑器按规则替换全文", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "hello world");
    useWorkspaceStore().setLeft(id, "hello world");
    const { useRulesStore } = await import("@/stores/rules");
    useRulesStore().addRule({
      id: "r1",
      name: "规则",
      find: "hello",
      replace: "你好",
      isRegex: false,
      matchCase: false,
    });

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    const stub = wrapper.get(".code-mirror-editor-stub");
    const zone = stub.element.parentElement!;
    // 规则数据
    const dt = {
      types: ["application/x-with-work-rule", "text/plain"],
      getData: (k: string) => (k === "application/x-with-work-rule" ? "r1" : ""),
    };
    const ev = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "dataTransfer", { value: dt });
    zone.dispatchEvent(ev);
    await nextTick();
    await nextTick();

    expect(store.workspaces[0].left).toBe("你好 world");
    wrapper.unmount();
  });

  it("DataTransfer.types 为 DOMStringList（无 includes）时拖入仍可用", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "原始内容");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    const stub = wrapper.get(".code-mirror-editor-stub");
    const zone = stub.element.parentElement!;

    // 模拟 Chrome 行为：types 是仅含 contains 的 DOMStringList-like 对象
    const dt = {
      types: {
        contains: (t: string) => t === "text/plain",
      },
      getData: (k: string) => (k === "text/plain" ? "拖入文本" : ""),
    };
    const ev = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "dataTransfer", { value: dt });
    zone.dispatchEvent(ev);
    await nextTick();
    await nextTick();

    expect(store.workspaces[0].left).toContain("拖入文本");
    wrapper.unmount();
  });
});

describe("EditorView 手机单栏模式", () => {
  it("默认显示左栏并可切换到右栏，两个编辑器保持挂载", async () => {
    const originalMatchMedia = window.matchMedia;
    const listeners = new Set<() => void>();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes("max-width: 767px"),
        media: query,
        onchange: null,
        addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: () => false,
      })),
    });

    try {
      const store = useWorkspaceStore();
      const id = store.createWorkspace();
      store.setLeft(id, "左栏内容");
      store.setRight(id, "右栏内容");
      const wrapper = mount(EditorView, { attachTo: document.body });
      await nextTick();

      const tabs = wrapper.findAll('[role="tab"]');
      expect(tabs).toHaveLength(2);
      expect(tabs[0]?.attributes("aria-selected")).toBe("true");
      expect(tabs[0]?.attributes("aria-controls")).toBe("ww-editor-pane-left");
      expect(wrapper.findAll(".code-mirror-editor-stub")).toHaveLength(2);
      const panes = wrapper.findAll("[data-ww-editor]");
      expect(panes[0]?.classes()).toContain("visible");
      expect(panes[0]?.attributes("role")).toBe("tabpanel");
      expect(panes[1]?.classes()).toContain("invisible");
      expect(panes[1]?.attributes("aria-hidden")).toBe("true");

      await tabs[0]!.trigger("keydown", { key: "ArrowRight" });
      await nextTick();
      expect(tabs[1]?.attributes("aria-selected")).toBe("true");
      expect(document.activeElement).toBe(tabs[1]?.element);
      await tabs[1]!.trigger("keydown", { key: "Home" });
      await nextTick();
      expect(tabs[0]?.attributes("aria-selected")).toBe("true");

      await tabs[1]!.trigger("click");
      await nextTick();
      expect(tabs[1]?.attributes("aria-selected")).toBe("true");
      expect(panes[1]?.classes()).toContain("visible");
      expect(panes[1]?.attributes("aria-hidden")).toBeUndefined();
      expect(panes[0]?.classes()).toContain("invisible");
      expect(wrapper.findAll('[role="toolbar"][aria-label="编辑器操作"]')).toHaveLength(0);
      expect(wrapper.get('button[aria-label="查找"]').text()).toContain("查找");
      const actionsButton = wrapper.get('button[aria-label="操作"]');
      expect(actionsButton.text()).toContain("操作");
      await actionsButton.trigger("click");
      await flushPromises();
      await nextTick();
      const actionsDialog = document.body.querySelector('[role="dialog"][aria-label="编辑操作"]');
      expect(actionsDialog).not.toBeNull();
      expect(actionsDialog?.textContent).toContain("提取差异");
      expect(actionsDialog?.textContent).toContain("对比模式");
      expect(actionsDialog?.textContent).toContain("暂存区");
      const swapButton = [...actionsDialog!.querySelectorAll("button")].find((button) =>
        button.textContent?.includes("交换左右内容"),
      );
      swapButton!.click();
      await flushPromises();
      await nextTick();
      expect(store.workspaces[0]).toMatchObject({ left: "右栏内容", right: "左栏内容" });
      wrapper.unmount();
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });
});

describe("EditorView 自绘拖拽（ww-card-drop）", () => {
  it("卡片文本拖入左编辑器：落点退化到光标处插入", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "原始内容");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    const leftZone = wrapper.get('[data-ww-editor="left"]');
    // 模拟 StagingPanel pointerup 时派发的自定义事件
    leftZone.element.dispatchEvent(
      new CustomEvent("ww-card-drop", {
        bubbles: true,
        detail: { kind: "staging", text: "卡片文本", clientX: 0, clientY: 0 },
      }),
    );
    await nextTick();
    await nextTick();

    // mock 的 getTargetAtClientPoint 返回 null → 插入到光标（1:1）
    expect(store.workspaces[0].left).toBe("卡片文本原始内容");
    wrapper.unmount();
  });

  it("卡片规则拖入右编辑器：按规则替换全文", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setRight(id, "foo bar");
    const { useRulesStore } = await import("@/stores/rules");
    useRulesStore().addRule({
      id: "r2",
      name: "规则二",
      find: "foo",
      replace: "福",
      isRegex: false,
      matchCase: false,
    });

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    const rightZone = wrapper.get('[data-ww-editor="right"]');
    rightZone.element.dispatchEvent(
      new CustomEvent("ww-card-drop", {
        bubbles: true,
        detail: { kind: "rule", ruleId: "r2", text: "规则二：foo → 福" },
      }),
    );
    await nextTick();
    await nextTick();

    expect(store.workspaces[0].right).toBe("福 bar");
    wrapper.unmount();
  });
});

describe("EditorView 设置联动", () => {
  it("修改字号/自动换行设置会实时更新编辑器选项", async () => {
    const { useSettingsStore } = await import("@/stores/settings");
    const settings = useSettingsStore();
    useWorkspaceStore().createWorkspace();
    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    const stub = wrapper.findComponent({ name: "CodeMirrorEditorStub" });
    expect(stub.props("options")).toMatchObject({ fontSize: 14, wordWrap: true });

    settings.setFontSize(18);
    settings.setWordWrap(false);
    await nextTick();

    const opts = stub.props("options") as Record<string, unknown>;
    expect(opts.fontSize).toBe(18);
    expect(opts.wordWrap).toBe(false);
    wrapper.unmount();
  });

  it("左右编辑器保留编码字体并追加项目中文回退", async () => {
    const { useSettingsStore } = await import("@/stores/settings");
    const settings = useSettingsStore();
    settings.setEditorFontFamily('"JetBrains Mono", monospace');
    useWorkspaceStore().createWorkspace();
    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    const editors = wrapper.findAllComponents({ name: "CodeMirrorEditorStub" });
    expect(editors).toHaveLength(2);
    for (const editor of editors) {
      expect((editor.props("options") as Record<string, unknown>).fontFamily).toBe(
        '"JetBrains Mono", MiSans, "HarmonyOS Sans SC", "Source Han Sans SC", "Noto Sans SC", system-ui, -apple-system, "Segoe UI", monospace, sans-serif',
      );
    }
    expect(settings.editorFontFamily).toBe('"JetBrains Mono", monospace');
    wrapper.unmount();
  });

  it("左右宽度分隔条可用方向键调节并播报当前比例", async () => {
    const { useSettingsStore } = await import("@/stores/settings");
    const settings = useSettingsStore();
    useWorkspaceStore().createWorkspace();
    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    const handle = wrapper.get('[role="separator"][aria-label="调节左右编辑器宽度"]');
    expect(handle.attributes("aria-valuenow")).toBe("50");
    await handle.trigger("keydown", { key: "ArrowRight" });
    expect(settings.editorSplit).toBeCloseTo(0.52);
    expect(handle.attributes("aria-valuenow")).toBe("52");
    wrapper.unmount();
  });
});

describe("EditorView 提取差异", () => {
  it("点击后原地更新两侧内容且不新建或切换工作区", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "甲\n共同\n乙");
    store.setRight(id, "共同\n丙");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    await wrapper.get('button[aria-label="提取差异"]').trigger("click");
    await nextTick();

    expect(store.workspaces).toHaveLength(1);
    expect(store.activeId).toBe(id);
    expect(store.workspaces[0]).toMatchObject({ left: "甲\n乙", right: "丙" });

    wrapper.unmount();
  });

  it("两侧没有独有行时保持原内容并提示", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "甲\n共同");
    store.setRight(id, "共同\n甲");
    const { useToastStore } = await import("@/stores/toast");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    await wrapper.get('button[aria-label="提取差异"]').trigger("click");
    await nextTick();

    expect(store.workspaces[0]).toMatchObject({
      left: "甲\n共同",
      right: "共同\n甲",
    });
    expect(useToastStore().toasts.map((item) => item.message)).toContain("两侧没有独有差异");

    wrapper.unmount();
  });

  it("两侧已无重复项时不提示替换内容", async () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace();
    store.setLeft(id, "甲\n");
    store.setRight(id, "乙\r\n");
    const { useToastStore } = await import("@/stores/toast");

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();

    await wrapper.get('button[aria-label="提取差异"]').trigger("click");
    await nextTick();

    expect(useToastStore().toasts.map((item) => item.message)).toContain(
      "两侧已是各自独有内容，无需提取",
    );
    expect(store.workspaces[0]).toMatchObject({ left: "甲\n", right: "乙\r\n" });

    wrapper.unmount();
  });
});

describe("EditorView 工作区切换防串写", () => {
  it("切换工作区时不会把旧编辑器内容串入新工作区", async () => {
    const store = useWorkspaceStore();
    const id1 = store.createWorkspace();
    store.setLeft(id1, "工作区1内容");
    const id2 = store.createWorkspace();
    store.setLeft(id2, "工作区2内容");
    store.setActive(id2);

    const wrapper = mount(EditorView, { attachTo: document.body });
    await nextTick();
    await nextTick();

    // 切换到工作区 1：换绑滞后窗口内编辑器仍持有工作区 2 的文档，
    // 双向同步必须跳过（不得把 store 值写入旧文档、也不得把旧文档内容写回 store）
    store.setActive(id1);
    await nextTick();
    await nextTick();

    expect(store.workspaces.find((w) => w.id === id1)!.left).toBe("工作区1内容");
    expect(store.workspaces.find((w) => w.id === id2)!.left).toBe("工作区2内容");
    wrapper.unmount();
  });
});
