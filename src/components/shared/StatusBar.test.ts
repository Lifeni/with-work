import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import StatusBar from "@/components/shared/StatusBar.vue";
import { resetStores } from "@/test/resetStores";
import { persistenceState } from "@/stores/persist";
import { useWorkspaceStore } from "@/stores/workspace";
import { useScheduleStore } from "@/stores/schedule";
import { otherTabCount } from "@/lib/multiTab";
import { resetRecentFilesForTests, workspaceFileBindings } from "@/lib/recentFiles";

async function mountStatusBar(path = "/editor", props: { compact?: boolean } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/editor",
        component: { template: "<div />" },
        meta: { appId: "text", appName: "文本", mainLabel: "文本工作区" },
      },
      {
        path: "/random/wheel",
        component: { template: "<div />" },
        meta: { appId: "random", appName: "随机", toolName: "转盘" },
      },
      {
        path: "/schedule",
        component: { template: "<div />" },
        meta: { appId: "schedule", appName: "日程", mainLabel: "日程" },
      },
    ],
  });
  await router.push(path);
  await router.isReady();
  return mount(StatusBar, {
    props,
    attachTo: document.body,
    global: { plugins: [router] },
  });
}

beforeEach(() => {
  resetStores();
  resetRecentFilesForTests();
  persistenceState.status = "saved";
  persistenceState.savedAt = null;
  persistenceState.error = null;
  otherTabCount.value = 0;
});

describe("StatusBar 保存状态", () => {
  it("按持久化层状态显示保存中、失败与真实保存时间", async () => {
    const wrapper = await mountStatusBar();

    persistenceState.status = "saving";
    await nextTick();
    expect(wrapper.get("[role='status']").text()).toContain("保存中");

    persistenceState.status = "error";
    persistenceState.error = "本地存储写入失败，最近的编辑可能没有保存";
    await nextTick();
    const failed = wrapper.get("[role='status']");
    expect(failed.text()).toContain("保存失败");
    expect(failed.attributes("title")).toContain("写入失败");

    persistenceState.status = "saved";
    persistenceState.savedAt = new Date(2026, 0, 2, 3, 4, 5).getTime();
    persistenceState.error = null;
    await nextTick();
    expect(wrapper.get("[role='status']").text()).toContain("已自动保存 03:04:05");

    wrapper.unmount();
  });

  it("网络断开时展示离线状态", async () => {
    const wrapper = await mountStatusBar();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    window.dispatchEvent(new Event("offline"));
    await nextTick();
    expect(wrapper.text()).toContain("离线");

    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    window.dispatchEvent(new Event("online"));
    await nextTick();
    expect(wrapper.text()).not.toContain("离线");
    wrapper.unmount();
  });

  it("显示当前工作区绑定的原文件", async () => {
    const workspace = useWorkspaceStore();
    const workspaceId = workspace.createWorkspace("会议");
    workspaceFileBindings.value = [
      {
        workspaceId,
        name: "会议记录.md",
        handle: {} as FileSystemFileHandle,
        boundAt: 1,
        side: "left",
      },
    ];

    const wrapper = await mountStatusBar();

    expect(wrapper.text()).toContain("会议记录.md");
    expect(wrapper.get("[title*='会议记录.md']").attributes("title")).toContain(
      "Ctrl/Cmd+S 将写回",
    );
    expect(wrapper.get("[title*='会议记录.md']").attributes("title")).toContain("左栏文件");
    wrapper.unmount();
  });

  it("检测到其他标签页时显示冲突提醒", async () => {
    otherTabCount.value = 2;
    const wrapper = await mountStatusBar();

    expect(wrapper.text()).toContain("2 个其他标签页");
    expect(wrapper.get("[title*='后写覆盖']")).toBeDefined();
    wrapper.unmount();
  });

  it("随机工具应用显示当前工具名而不是文字工作区信息", async () => {
    useWorkspaceStore().createWorkspace("文字工作区");
    const wrapper = await mountStatusBar("/random/wheel");

    expect(wrapper.text()).toContain("转盘");
    expect(wrapper.text()).not.toContain("文字工作区");
    expect(wrapper.text()).toContain("已自动保存");
    wrapper.unmount();
  });

  it("日程任务应用显示日程与待办统计", async () => {
    useWorkspaceStore().createWorkspace("文字工作区");
    const schedule = useScheduleStore();
    schedule.addEvent({
      title: "周会",
      date: "2026-12-18",
      startTime: "09:00",
      endTime: "10:00",
      note: "",
    });
    schedule.addTask({ title: "待办", dueDate: "", priority: "medium" });
    const done = schedule.addTask({ title: "已完成", dueDate: "", priority: "medium" })!;
    schedule.toggleTask(done.id);

    const wrapper = await mountStatusBar("/schedule");

    expect(wrapper.text()).toContain("日程");
    expect(wrapper.text()).toContain("1 项日程");
    expect(wrapper.text()).toContain("1 项待办");
    expect(wrapper.text()).not.toContain("文字工作区");
    expect(wrapper.text()).toContain("已自动保存");
    wrapper.unmount();
  });

  it("手机紧凑模式默认隐藏，异常状态使用短文案提示", async () => {
    persistenceState.savedAt = new Date(2026, 0, 2, 3, 4, 5).getTime();
    const wrapper = await mountStatusBar("/schedule", { compact: true });

    expect(wrapper.find("footer").exists()).toBe(false);

    persistenceState.status = "error";
    persistenceState.error = "本地存储写入失败";
    await nextTick();
    expect(wrapper.get("footer").classes()).toContain("h-6");
    expect(wrapper.text()).toContain("保存失败");
    expect(wrapper.text()).not.toContain("已自动保存");

    persistenceState.status = "saved";
    persistenceState.error = null;
    otherTabCount.value = 1;
    await nextTick();
    expect(wrapper.get("footer").text()).toContain("1 个标签");
    wrapper.unmount();
  });
});
