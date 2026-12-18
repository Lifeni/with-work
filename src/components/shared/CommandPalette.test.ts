import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import CommandPalette from "@/components/shared/CommandPalette.vue";
import { resetStores } from "@/test/resetStores";
import { useUiStore } from "@/stores/ui";
import { useWorkspaceStore } from "@/stores/workspace";
import { setActiveEditor } from "@/lib/editorBridge";
import { createMockEditor } from "@/test/mockEditor";

beforeEach(() => {
  resetStores();
});

async function mountPalette(path = "/editor") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/editor",
        component: { template: "<div />" },
        meta: { appId: "text", appName: "文字处理" },
      },
      {
        path: "/random",
        component: { template: "<div />" },
        redirect: "/random/wheel",
        meta: { appId: "random", appName: "随机工具" },
        children: [
          { path: "wheel", component: { template: "<div />" }, meta: { toolName: "随机转盘" } },
          { path: "numbers", component: { template: "<div />" }, meta: { toolName: "随机数字" } },
          { path: "pick", component: { template: "<div />" }, meta: { toolName: "随机抽签" } },
          { path: "shuffle", component: { template: "<div />" }, meta: { toolName: "洗牌分组" } },
        ],
      },
      {
        path: "/schedule",
        component: { template: "<div />" },
        meta: { appId: "schedule", appName: "日程任务", mainLabel: "日程任务" },
      },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(CommandPalette, {
    attachTo: document.body,
    global: { plugins: [router] },
  });
  return { wrapper, router };
}

async function paletteInput() {
  await vi.waitFor(() => {
    expect(document.querySelector('input[aria-label="搜索命令"]')).not.toBeNull();
  });
  return document.querySelector('input[aria-label="搜索命令"]') as HTMLInputElement;
}

async function typeQuery(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

describe("CommandPalette", () => {
  it("Ctrl+K 打开命令面板并自动聚焦搜索框", async () => {
    const { wrapper } = await mountPalette();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
    await flushPromises();

    expect(useUiStore().commandPaletteOpen).toBe(true);
    const input = await paletteInput();
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
    wrapper.unmount();
  });

  it("非拉丁键盘布局下按物理键位 K 仍可打开命令面板", async () => {
    const { wrapper } = await mountPalette();
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "л", code: "KeyK", ctrlKey: true, cancelable: true }),
    );
    await flushPromises();

    expect(useUiStore().commandPaletteOpen).toBe(true);
    wrapper.unmount();
  });

  it("非拉丁键盘布局下按物理键位 P 仍可打开命令面板", async () => {
    const { wrapper } = await mountPalette();
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "З",
        code: "KeyP",
        ctrlKey: true,
        shiftKey: true,
        cancelable: true,
      }),
    );
    await flushPromises();

    expect(useUiStore().commandPaletteOpen).toBe(true);
    wrapper.unmount();
  });

  it("Ctrl+Shift+P 可作为命令面板快捷键别名", async () => {
    const { wrapper } = await mountPalette();
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "P",
        code: "KeyP",
        ctrlKey: true,
        shiftKey: true,
        cancelable: true,
      }),
    );
    await flushPromises();

    expect(useUiStore().commandPaletteOpen).toBe(true);
    wrapper.unmount();
  });

  it("目标元素阻止冒泡时仍能从捕获阶段打开命令面板", async () => {
    const { wrapper } = await mountPalette();
    const target = document.createElement("textarea");
    document.body.appendChild(target);
    target.addEventListener("keydown", (event) => event.stopPropagation());
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "k",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await flushPromises();

    expect(useUiStore().commandPaletteOpen).toBe(true);
    target.remove();
    wrapper.unmount();
  });

  it("Ctrl+Shift+K 保留编辑器删除行快捷键，不打开命令面板", async () => {
    const { wrapper } = await mountPalette();
    const event = new KeyboardEvent("keydown", {
      key: "K",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);
    await flushPromises();

    expect(useUiStore().commandPaletteOpen).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    wrapper.unmount();
  });

  it("搜索并执行新建工作区命令", async () => {
    const { wrapper } = await mountPalette();
    useUiStore().setCommandPaletteOpen(true);
    const input = await paletteInput();
    await typeQuery(input, "新建");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    await vi.waitFor(() => {
      expect(useWorkspaceStore().workspaces).toHaveLength(1);
    });
    expect(useUiStore().commandPaletteOpen).toBe(false);
    wrapper.unmount();
  });

  it("搜索文本工具并在当前工作区执行", async () => {
    const workspace = useWorkspaceStore();
    const id = workspace.createWorkspace();
    workspace.setLeft(id, "b\na");

    const { wrapper } = await mountPalette();
    useUiStore().setCommandPaletteOpen(true);
    const input = await paletteInput();
    await typeQuery(input, "升序");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    await vi.waitFor(() => {
      expect(workspace.workspaces[0].left).toBe("a\nb");
    });
    wrapper.unmount();
  });

  it("执行文本工具时先恢复旧焦点，再由工具把焦点交还编辑器", async () => {
    const workspace = useWorkspaceStore();
    const id = workspace.createWorkspace();
    workspace.setLeft(id, "b\na");
    const mock = createMockEditor("b\na");
    const focusSpy = vi.spyOn(mock.editor, "focus");
    setActiveEditor(mock.editor);
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    const restoreSpy = vi.spyOn(trigger, "focus");
    trigger.focus();

    const { wrapper } = await mountPalette();
    useUiStore().setCommandPaletteOpen(true);
    const input = await paletteInput();
    await typeQuery(input, "升序");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await flushPromises();

    expect(restoreSpy).toHaveBeenCalled();
    expect(focusSpy).toHaveBeenCalled();
    expect(restoreSpy.mock.invocationCallOrder[0]).toBeLessThan(
      focusSpy.mock.invocationCallOrder[0],
    );

    setActiveEditor(null);
    wrapper.unmount();
  });

  it("随机工具路由下提供随机工具命令并过滤文字工作区命令", async () => {
    const { wrapper, router } = await mountPalette("/random/wheel");
    useUiStore().setCommandPaletteOpen(true);
    const input = await paletteInput();

    await typeQuery(input, "新建");
    expect(document.body.textContent).toContain("没有匹配的命令");

    await typeQuery(input, "随机抽签");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe("/random/pick");
    });
    wrapper.unmount();
  });

  it("命令面板可切换到日程任务应用", async () => {
    const { wrapper, router } = await mountPalette("/editor");
    useUiStore().setCommandPaletteOpen(true);
    const input = await paletteInput();
    await typeQuery(input, "日程任务");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe("/schedule");
    });
    wrapper.unmount();
  });
});
