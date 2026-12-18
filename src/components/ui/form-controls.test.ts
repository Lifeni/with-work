import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { NInput } from "naive-ui";
import Input from "@/components/ui/input.vue";
import Textarea from "@/components/ui/textarea.vue";

describe("表单控件可访问名称", () => {
  it("Input 将 aria-label 传给原生输入框", () => {
    const wrapper = mount(Input, {
      attrs: { "aria-label": "查找文本" },
    });

    expect(wrapper.get("input").attributes("aria-label")).toBe("查找文本");
    expect(wrapper.get(".n-input").attributes("aria-label")).toBeUndefined();
  });

  it("Textarea 将 aria-label 传给原生文本域", () => {
    const wrapper = mount(Textarea, {
      attrs: { "aria-label": "模板内容" },
    });

    expect(wrapper.get("textarea").attributes("aria-label")).toBe("模板内容");
    expect(wrapper.get(".n-input").attributes("aria-label")).toBeUndefined();
  });

  it("Input 和 Textarea 显式采用 Naive 有边框形态", () => {
    const input = mount(Input);
    const textarea = mount(Textarea);
    expect(input.findComponent(NInput).props("bordered")).toBe(true);
    expect(textarea.findComponent(NInput).props("bordered")).toBe(true);
    input.unmount();
    textarea.unmount();
  });

  it("原生日期与时间输入不叠加 Naive 默认占位层", () => {
    for (const type of ["date", "time", "datetime-local", "month", "week"]) {
      const wrapper = mount(Input, {
        attrs: { type, "aria-label": "原生时间控件" },
      });
      expect(wrapper.findComponent(NInput).props("placeholder")).toBe("");
      expect(wrapper.find(".n-input__placeholder").exists()).toBe(false);
      expect(wrapper.get("input").attributes("type")).toBe(type);
      wrapper.unmount();
    }

    const textInput = mount(Input, {
      attrs: { "aria-label": "普通输入", placeholder: "搜索" },
    });
    expect(textInput.findComponent(NInput).props("placeholder")).toBe("搜索");
    expect(textInput.get(".n-input__placeholder").text()).toBe("搜索");
    textInput.unmount();
  });

  it("受控 Input 输入后发出 update:modelValue 事件", async () => {
    const wrapper = mount(Input, {
      props: { modelValue: "" },
      attrs: { "aria-label": "测试输入" },
    });

    await wrapper.get("input").setValue("(");

    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["("]);
  });
});
