import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick } from "vue";
import { MOBILE_LAYOUT_QUERY, useMobileLayout } from "./useMobileLayout";

const Probe = defineComponent({
  setup() {
    const mobile = useMobileLayout();
    return () => h("div", mobile.value ? "mobile" : "desktop");
  },
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useMobileLayout", () => {
  it("初始化读取媒体查询并在视口变化时同步", async () => {
    let matches = false;
    const listeners = new Set<() => void>();
    const mediaQuery = {
      get matches() {
        return matches;
      },
      media: MOBILE_LAYOUT_QUERY,
      onchange: null,
      addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
    const matchMedia = vi.fn(() => mediaQuery);
    Object.defineProperty(window, "matchMedia", { configurable: true, value: matchMedia });

    const wrapper = mount(Probe);
    expect(matchMedia).toHaveBeenCalledWith(MOBILE_LAYOUT_QUERY);
    expect(wrapper.text()).toBe("desktop");

    matches = true;
    for (const listener of listeners) listener();
    await nextTick();
    expect(wrapper.text()).toBe("mobile");
    wrapper.unmount();
    expect(listeners.size).toBe(0);
  });
});
