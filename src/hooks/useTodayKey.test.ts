import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick } from "vue";
import { useTodayKey } from "./useTodayKey";

const Probe = defineComponent({
  setup() {
    const todayKey = useTodayKey();
    return () => h("div", todayKey.value);
  },
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useTodayKey", () => {
  it("跨过本地午夜后自动更新日期", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 23, 59, 59, 900));
    const wrapper = mount(Probe);
    expect(wrapper.text()).toBe("2026-12-18");

    await vi.advanceTimersByTimeAsync(1000);
    await nextTick();
    expect(wrapper.text()).toBe("2026-12-19");
    wrapper.unmount();
  });

  it("窗口重新获得焦点时校正日期", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
    const wrapper = mount(Probe);
    expect(wrapper.text()).toBe("2026-12-18");

    vi.setSystemTime(new Date(2026, 11, 19, 9, 0, 0));
    window.dispatchEvent(new Event("focus"));
    await nextTick();
    expect(wrapper.text()).toBe("2026-12-19");
    wrapper.unmount();
  });
});
