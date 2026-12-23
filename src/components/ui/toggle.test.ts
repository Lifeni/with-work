import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { NTooltip } from "naive-ui";
import Toggle from "@/components/ui/toggle.vue";
import { MOBILE_LAYOUT_QUERY } from "@/hooks/useMobileLayout";

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: originalMatchMedia,
  });
});

describe("Toggle iconOnly", () => {
  it("纯图标开关使用固定方形尺寸并启用 tooltip", () => {
    const wrapper = mount(Toggle, {
      props: { iconOnly: true, title: "正则表达式" },
      slots: { default: "<span>icon</span>" },
    });

    expect(wrapper.findComponent(NTooltip).exists()).toBe(true);
    const button = wrapper.get('[aria-label="正则表达式"]');
    expect(button.attributes("title")).toBeUndefined();
    expect(button.classes()).toContain("ww-icon-btn");
    expect(button.classes()).toContain("shrink-0");
  });

  it("开启态使用品牌主色而不是弱化背景", () => {
    const wrapper = mount(Toggle, {
      props: { active: true },
      slots: { default: "开启" },
    });

    const button = wrapper.get("button");
    expect(button.attributes("aria-pressed")).toBe("true");
    expect(button.attributes("style")).not.toContain("var(--accent)");
  });

  it("手机端使用原生紧凑按钮与柔和选中态", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query === MOBILE_LAYOUT_QUERY,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      })),
    });
    const wrapper = mount(Toggle, {
      props: { active: true, iconOnly: true, title: "正则表达式" },
      slots: { default: "<span>icon</span>" },
    });

    const button = wrapper.get("button");
    expect(button.classes()).toEqual(
      expect.arrayContaining(["ww-toggle", "h-8", "w-8", "bg-primary/10", "text-primary"]),
    );
    expect(button.attributes("aria-pressed")).toBe("true");
    expect(button.attributes("aria-label")).toBe("正则表达式");
    wrapper.unmount();
  });
});
