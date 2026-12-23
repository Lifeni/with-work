import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import ScheduleApp from "./ScheduleApp.vue";
import AppDialog from "@/components/ui/dialog.vue";
import { resetStores } from "@/test/resetStores";

const originalMatchMedia = window.matchMedia;

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })),
  });
}

function mockMatchMediaState(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const mediaQueryList = {
    get matches() {
      return matches;
    },
    media: "",
    onchange: null,
    addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  };
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => mediaQueryList),
  });
  return {
    set(next: boolean) {
      matches = next;
      for (const listener of [...listeners]) listener();
    },
  };
}

beforeEach(() => {
  resetStores();
});

afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: originalMatchMedia,
  });
});

describe("ScheduleApp 手机视图", () => {
  it("默认显示一周日期与当日日程，并可在日程/任务间切换", async () => {
    mockMatchMedia(true);
    const wrapper = mount(ScheduleApp, { attachTo: document.body });
    await flushPromises();
    await nextTick();

    expect(wrapper.find('[role="group"][aria-label="日程任务视图"]').exists()).toBe(true);
    expect(wrapper.find('[role="group"][aria-label="一周日期"]').exists()).toBe(true);
    expect(wrapper.find('input[aria-label="新任务标题"]').isVisible()).toBe(false);

    await wrapper.get('button[aria-label="任务"]').trigger("click");
    await nextTick();
    const taskInput = wrapper.get('input[aria-label="新任务标题"]');
    expect(taskInput.isVisible()).toBe(true);
    expect(wrapper.find('[role="group"][aria-label="一周日期"]').isVisible()).toBe(false);
    await taskInput.setValue("未保存任务草稿");

    await wrapper.get('button[aria-label="日程"]').trigger("click");
    await nextTick();
    expect(wrapper.find('[role="group"][aria-label="一周日期"]').isVisible()).toBe(true);
    expect(taskInput.isVisible()).toBe(false);

    await wrapper.get('button[aria-label="任务"]').trigger("click");
    await nextTick();
    expect((taskInput.element as HTMLInputElement).value).toBe("未保存任务草稿");
    wrapper.unmount();
  });

  it("离开手机布局时关闭手机月历弹窗，再回到手机布局不自动弹出", async () => {
    const media = mockMatchMediaState(true);
    const wrapper = mount(ScheduleApp, { attachTo: document.body });
    await flushPromises();
    await nextTick();

    const calendarButton = wrapper.findAll("button").find((button) => button.text() === "月历");
    await calendarButton!.trigger("click");
    await nextTick();
    const calendarDialog = () =>
      wrapper.findAllComponents(AppDialog).find((dialog) => dialog.props("title") === "选择日期");
    expect(calendarDialog()?.props("open")).toBe(true);

    media.set(false);
    await nextTick();
    expect(calendarDialog()).toBeUndefined();

    media.set(true);
    await nextTick();
    expect(calendarDialog()?.props("open")).toBe(false);
    wrapper.unmount();
  });
});
