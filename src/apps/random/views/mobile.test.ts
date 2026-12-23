import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { MOBILE_LAYOUT_QUERY } from "@/hooks/useMobileLayout";
import { resetStores } from "@/test/resetStores";
import NumbersView from "@/apps/random/views/NumbersView.vue";
import PickView from "@/apps/random/views/PickView.vue";
import ShuffleView from "@/apps/random/views/ShuffleView.vue";
import WheelView from "@/apps/random/views/WheelView.vue";

const originalMatchMedia = window.matchMedia;

function mockMobileLayout() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) =>
      ({
        matches: query === MOBILE_LAYOUT_QUERY,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  });
}

function buttonsWithText(wrapper: VueWrapper, text: string) {
  return wrapper.findAll("button").filter((button) => button.text().includes(text));
}

beforeEach(() => {
  resetStores();
  mockMobileLayout();
});

afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: originalMatchMedia,
  });
});

describe("随机工具手机布局", () => {
  it("四个工具均有粘性主操作栏、紧凑文本域与单一主按钮", () => {
    const cases = [
      { component: WheelView, action: "开始抽取", rows: 4 },
      { component: NumbersView, action: "生成随机数字", rows: null },
      { component: PickView, action: "抽取", rows: 4 },
      { component: ShuffleView, action: "开始洗牌", rows: 4 },
    ] as const;

    for (const item of cases) {
      const wrapper = mount(item.component);
      const actionBar = wrapper.get("[data-ww-mobile-action]");
      expect(actionBar.classes()).toEqual(expect.arrayContaining(["sticky", "top-0"]));
      const actionButton = actionBar
        .findAll("button")
        .find((button) => button.text().includes(item.action));
      expect(actionButton, item.action).toBeTruthy();
      expect(actionButton!.classes()).toContain("!h-10");
      expect(buttonsWithText(wrapper, item.action)).toHaveLength(1);
      if (item.rows !== null) {
        expect(wrapper.get("textarea").attributes("rows")).toBe(String(item.rows));
      }
      wrapper.unmount();
    }
  });

  it("手机操作栏可直接生成结果，工具内开关保持 32px 紧凑高度", async () => {
    const numbers = mount(NumbersView);
    const actionButton = numbers
      .get("[data-ww-mobile-action]")
      .findAll("button")
      .find((button) => button.text().includes("生成随机数字"));
    await actionButton!.trigger("click");
    await nextTick();
    expect(numbers.text()).toContain("数字 · 1 个");

    const toggles = numbers
      .findAll("button[aria-pressed]")
      .filter((button) => button.text().trim().length > 0);
    expect(toggles.length).toBeGreaterThan(0);
    for (const toggle of toggles) {
      expect(toggle.classes()).toContain("ww-toggle");
      expect(toggle.classes()).toContain("h-8");
    }
    numbers.unmount();
  });
});
