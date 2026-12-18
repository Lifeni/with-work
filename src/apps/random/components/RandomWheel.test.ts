import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import RandomWheel from "@/apps/random/components/RandomWheel.vue";

describe("RandomWheel", () => {
  it("单项时绘制完整圆形扇区并显示标签", () => {
    const wrapper = mount(RandomWheel, {
      props: { items: ["唯一选项"], rotation: 0 },
    });

    const path = wrapper.get("svg path");
    expect(path.attributes("d")?.match(/ A /g)).toHaveLength(2);
    expect(wrapper.get("svg").text()).toContain("唯一选项");
    wrapper.unmount();
  });

  it("顶部指针尖端指向转盘内部", () => {
    const wrapper = mount(RandomWheel, {
      props: { items: ["甲", "乙"], rotation: 0 },
    });

    const points = wrapper.get("polygon").attributes("points")!.split(" ");
    const tipY = Number(points.find((point) => point.startsWith("160,"))!.split(",")[1]);
    const baseYs = points
      .filter((point) => !point.startsWith("160,"))
      .map((point) => Number(point.split(",")[1]));
    expect(tipY).toBeGreaterThan(Math.max(...baseYs));
    wrapper.unmount();
  });
});
