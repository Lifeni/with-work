import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import ToolsRail from "@/components/shared/ToolsRail.vue";
import DropdownMenu from "@/components/ui/dropdown-menu.vue";
import TooltipIconButton from "@/components/ui/tooltip-icon-button.vue";
import { resetStores } from "@/test/resetStores";
import { useWorkspaceStore } from "@/stores/workspace";
import { resetRecentFilesForTests } from "@/lib/recentFiles";
import { clearRecentFiles } from "@/lib/persistenceDb";

async function mountRail(path = "/editor/ws-test") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/editor/:workspaceId?",
        component: { template: "<div />" },
        meta: { appId: "text" },
      },
      {
        path: "/random/:tool?",
        component: { template: "<div />" },
        meta: { appId: "random" },
      },
      {
        path: "/schedule",
        component: { template: "<div />" },
        meta: { appId: "schedule" },
      },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(ToolsRail, {
    attachTo: document.body,
    global: { plugins: [router] },
  });
  return { wrapper, router };
}

beforeEach(async () => {
  resetStores();
  resetRecentFilesForTests();
  await clearRecentFiles();
  delete (window as Window & { showOpenFilePicker?: unknown }).showOpenFilePicker;
});

describe("ToolsRail 文件打开", () => {
  it("左侧应用入口指向文字处理应用并标记当前项", async () => {
    const { wrapper } = await mountRail();
    const link = wrapper.get('a[aria-label="文字处理"]');

    expect(link.attributes("href")).toBe("/editor");
    expect(link.attributes("aria-current")).toBe("page");
    expect(wrapper.find('nav[aria-label="工作台应用"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it("随机工具应用中隐藏文件菜单与文字工作区导出项", async () => {
    const { wrapper } = await mountRail("/random/wheel");

    expect(wrapper.find('button[aria-label="打开文件与最近文件"]').exists()).toBe(false);
    const exportMenu = wrapper
      .findAllComponents(DropdownMenu)
      .find((menu) => menu.props("ariaLabel") === "导出数据");
    const keys = (exportMenu?.props("options") as { key: string; label?: string }[]).map(
      (option) => option.key,
    );
    expect(keys).toContain("export-backup");
    expect(keys).toContain("export-rules");
    expect(keys).not.toContain("export-workspace");
    wrapper.unmount();
  });

  it("文字应用保留文件菜单与当前工作区导出项", async () => {
    const { wrapper } = await mountRail();

    expect(wrapper.find('button[aria-label="打开文件与最近文件"]').exists()).toBe(true);
    const exportMenu = wrapper
      .findAllComponents(DropdownMenu)
      .find((menu) => menu.props("ariaLabel") === "导出数据");
    const keys = (exportMenu?.props("options") as { key: string; label?: string }[]).map(
      (option) => option.key,
    );
    expect(keys).toContain("export-workspace");
    wrapper.unmount();
  });

  it("日程任务应用标记当前入口并隐藏文字专属入口", async () => {
    const { wrapper } = await mountRail("/schedule");

    const scheduleLink = wrapper.get('a[aria-label="日程任务"]');
    expect(scheduleLink.attributes("href")).toBe("/schedule");
    expect(scheduleLink.attributes("aria-current")).toBe("page");
    expect(wrapper.get('a[aria-label="文字处理"]').attributes("aria-current")).toBeUndefined();
    expect(wrapper.findAll('nav[aria-label="工作台应用"] a')).toHaveLength(3);
    expect(wrapper.find('button[aria-label="打开文件与最近文件"]').exists()).toBe(false);
    const exportMenu = wrapper
      .findAllComponents(DropdownMenu)
      .find((menu) => menu.props("ariaLabel") === "导出数据");
    const keys = (exportMenu?.props("options") as { key: string; label?: string }[]).map(
      (option) => option.key,
    );
    expect(keys).not.toContain("export-workspace");
    wrapper.unmount();
  });

  it("键盘聚焦应用入口时显示文字提示", async () => {
    const { wrapper } = await mountRail();
    const link = wrapper.get('a[aria-label="文字处理"]');

    await link.trigger("focus");
    await vi.waitFor(() => {
      expect(document.body.textContent).toContain("文字处理");
    });

    await link.trigger("blur");
    await vi.waitFor(() => {
      expect(document.querySelector(".n-tooltip")).toBeNull();
    });
    wrapper.unmount();
  });

  it("命令面板入口提示列出两组快捷键", async () => {
    const { wrapper } = await mountRail();
    const commandButton = wrapper
      .findAllComponents(TooltipIconButton)
      .find((item) => String(item.props("title")).includes("命令面板"));

    expect(commandButton?.props("title")).toContain("Ctrl/Cmd+K");
    expect(commandButton?.props("title")).toContain("Ctrl/Cmd+Shift+P");
    wrapper.unmount();
  });

  it("打开文本文件后创建同名工作区并写入左栏", async () => {
    const { wrapper } = await mountRail();
    const input = wrapper.get('input[type="file"][accept*=".txt"]');
    const file = {
      name: "会议记录.md",
      size: 6,
      text: async () => "会议内容",
    } as unknown as File;
    Object.defineProperty(input.element, "files", { configurable: true, value: [file] });

    await input.trigger("change");
    await vi.waitFor(() => {
      expect(useWorkspaceStore().workspaces[0]?.name).toBe("会议记录");
      expect(useWorkspaceStore().workspaces[0]?.left).toBe("会议内容");
    });
    wrapper.unmount();
  });

  it("支持系统文件选择器时直接创建同名工作区并写入", async () => {
    const handle = {
      name: "会议记录.md",
      kind: "file",
      getFile: async () => new File(["# 会议记录"], "会议记录.md", { type: "text/markdown" }),
      isSameEntry: async () => true,
      queryPermission: async () => "granted",
    } as unknown as FileSystemFileHandle;
    Object.defineProperty(window, "showOpenFilePicker", {
      configurable: true,
      value: vi.fn(async () => [handle]),
    });
    const { wrapper } = await mountRail();

    window.dispatchEvent(new CustomEvent("ww-open-text-file"));

    await vi.waitFor(() => {
      expect(useWorkspaceStore().workspaces[0]?.name).toBe("会议记录");
      expect(useWorkspaceStore().workspaces[0]?.left).toBe("# 会议记录");
    });
    wrapper.unmount();
  });
});
