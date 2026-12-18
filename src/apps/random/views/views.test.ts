import { beforeEach, describe, expect, it } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { resetStores } from "@/test/resetStores";
import { createDefaultRandomState } from "@/lib/randomState";
import { useRandomStore } from "@/stores/random";
import NumbersView from "@/apps/random/views/NumbersView.vue";
import PickView from "@/apps/random/views/PickView.vue";
import ShuffleView from "@/apps/random/views/ShuffleView.vue";
import WheelView from "@/apps/random/views/WheelView.vue";

beforeEach(() => {
  resetStores();
});

describe("随机工具视图", () => {
  it("备份恢复到随机工具后同步各视图输入草稿", async () => {
    const store = useRandomStore();
    const wheel = mount(WheelView);
    const numbers = mount(NumbersView);
    const pick = mount(PickView);
    const shuffle = mount(ShuffleView);

    store.replaceAll({
      ...createDefaultRandomState(),
      wheelOptions: ["恢复甲", "恢复乙"],
      numberMin: 7,
      numberMax: 9,
      numberCount: 3,
      pickNames: ["恢复 A", "恢复 B"],
      pickCount: 2,
      shuffleItems: ["恢复 X", "恢复 Y", "恢复 Z"],
      shuffleMode: "groups",
      shuffleGroupValue: 4,
    });
    await nextTick();

    expect(wheel.get('textarea[aria-label="转盘选项"]').element).toHaveProperty(
      "value",
      "恢复甲\n恢复乙",
    );
    expect(
      numbers
        .findAll('input[type="number"]')
        .map((input) => (input.element as HTMLInputElement).value),
    ).toEqual(["7", "9", "3"]);
    expect(pick.get('textarea[aria-label="候选项名单"]').element).toHaveProperty(
      "value",
      "恢复 A\n恢复 B",
    );
    expect(pick.get('input[type="number"]').element).toHaveProperty("value", "2");
    expect(shuffle.get('textarea[aria-label="项目列表"]').element).toHaveProperty(
      "value",
      "恢复 X\n恢复 Y\n恢复 Z",
    );
    expect(shuffle.get('input[type="number"]').element).toHaveProperty("value", "4");

    wheel.unmount();
    numbers.unmount();
    pick.unmount();
    shuffle.unmount();
  });

  it("超限列表保留上次有效状态并显示提示", async () => {
    const store = useRandomStore();
    const wheel = mount(WheelView);
    await wheel
      .get('textarea[aria-label="转盘选项"]')
      .setValue(Array.from({ length: 25 }, (_, index) => `项 ${index}`).join("\n"));
    expect(store.wheelOptions).toEqual(createDefaultRandomState().wheelOptions);
    expect(wheel.get('[role="alert"]').text()).toContain("最多支持 24 个选项");
    expect(wheel.findAll('svg[viewBox="0 0 320 320"] path')).toHaveLength(5);

    const pick = mount(PickView);
    await pick
      .get('textarea[aria-label="候选项名单"]')
      .setValue(Array.from({ length: 201 }, (_, index) => `候选 ${index}`).join("\n"));
    expect(store.pickNames).toEqual(createDefaultRandomState().pickNames);
    expect(pick.get('[role="alert"]').text()).toContain("最多支持 200 个候选项");
    const drawButton = pick.findAll("button").find((button) => button.text().includes("抽取"));
    expect(drawButton?.attributes("disabled")).toBeDefined();

    const shuffle = mount(ShuffleView);
    await shuffle
      .get('textarea[aria-label="项目列表"]')
      .setValue(Array.from({ length: 201 }, (_, index) => `项目 ${index}`).join("\n"));
    expect(store.shuffleItems).toEqual(createDefaultRandomState().shuffleItems);
    expect(shuffle.get('[role="alert"]').text()).toContain("最多支持 200 个项目");

    wheel.unmount();
    pick.unmount();
    shuffle.unmount();
  });

  it("备份恢复时重算盘面并清除瞬时结果", async () => {
    const store = useRandomStore();
    store.setWheelOptions(["甲", "乙", "丙"]);
    const wheel = mount(WheelView);
    await nextTick();
    const wheelPaths = () => wheel.findAll('svg[viewBox="0 0 320 320"] path');
    expect(wheelPaths()).toHaveLength(3);

    store.replaceAll({
      ...createDefaultRandomState(),
      wheelOptions: ["甲", "乙", "丙"],
      wheelRemovePicked: true,
      wheelPicked: ["甲"],
    });
    await nextTick();
    expect(wheelPaths()).toHaveLength(2);

    const numbers = mount(NumbersView);
    const pick = mount(PickView);
    const shuffle = mount(ShuffleView);
    const clickButton = async (wrapper: VueWrapper, text: string) => {
      const button = wrapper.findAll("button").find((item) => item.text().includes(text));
      expect(button).toBeTruthy();
      await button!.trigger("click");
    };
    await clickButton(numbers, "生成随机数字");
    await clickButton(pick, "抽取");
    await clickButton(shuffle, "开始洗牌");
    await nextTick();
    expect(numbers.text()).toContain("随机数字 · 1 个");
    expect(pick.text()).toContain("本次抽中");
    expect(shuffle.find("ol").exists()).toBe(true);

    await clickButton(shuffle, "均衡分组");
    await nextTick();
    expect(shuffle.find("ol").exists()).toBe(false);

    store.replaceAll(createDefaultRandomState());
    await nextTick();
    expect(numbers.text()).not.toContain("随机数字 · 1 个");
    expect(numbers.text()).toContain("结果会显示在这里。");
    expect(pick.text()).not.toContain("本次抽中");
    expect(shuffle.find("ol").exists()).toBe(false);

    wheel.unmount();
    numbers.unmount();
    pick.unmount();
    shuffle.unmount();
  });
});
