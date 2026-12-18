import { beforeEach, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import EventAgenda from "./EventAgenda.vue";
import TaskPanel from "./TaskPanel.vue";
import { createDefaultScheduleState } from "@/lib/scheduleState";
import { useScheduleStore } from "@/stores/schedule";
import { resetStores } from "@/test/resetStores";

beforeEach(() => {
  resetStores();
});

describe("EventAgenda 表单", () => {
  it("输入变化后清除校验错误", async () => {
    const wrapper = mount(EventAgenda, { props: { date: "2026-12-18" } });
    const createButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("新建日程"));
    await createButton!.trigger("click");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.get('[role="alert"]').text()).toContain("请输入日程标题。");

    await wrapper.get('input[aria-label="日程标题"]').setValue("项目周会");
    await nextTick();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("备份恢复时关闭编辑表单与删除确认", async () => {
    const store = useScheduleStore();
    store.addEvent({
      title: "待编辑日程",
      date: "2026-12-18",
      startTime: "",
      endTime: "",
      note: "",
    });
    const wrapper = mount(EventAgenda, { props: { date: "2026-12-18" } });
    await nextTick();
    await wrapper.get('button[aria-label^="编辑日程："]').trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("编辑日程");

    store.replaceAll(createDefaultScheduleState());
    await nextTick();
    await flushPromises();
    expect(wrapper.text()).not.toContain("编辑日程");
    expect(wrapper.text()).toContain("这一天还没有日程");
    wrapper.unmount();
  });
});

describe("TaskPanel 表单", () => {
  it("显示可见标签，并在输入变化后清除校验错误", async () => {
    const wrapper = mount(TaskPanel, { props: { todayKey: "2026-12-18" } });
    expect(wrapper.text()).toContain("任务标题");
    expect(wrapper.text()).toContain("截止日期");
    expect(wrapper.text()).toContain("优先级");

    await wrapper.get('input[aria-label="新任务标题"]').setValue("T".repeat(121));
    await wrapper.get("form").trigger("submit");
    expect(wrapper.get('[role="alert"]').text()).toContain("最多 120 个字");

    await wrapper.get('input[aria-label="新任务标题"]').setValue("整理周报");
    await nextTick();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("备份恢复时关闭编辑表单", async () => {
    const store = useScheduleStore();
    store.addTask({ title: "待编辑任务", dueDate: "", priority: "medium" });
    const wrapper = mount(TaskPanel, { props: { todayKey: "2026-12-18" } });
    await nextTick();
    await wrapper.get('button[aria-label^="编辑任务："]').trigger("click");
    await nextTick();
    expect(wrapper.text()).toContain("编辑任务");

    store.replaceAll(createDefaultScheduleState());
    await nextTick();
    await flushPromises();
    expect(wrapper.text()).not.toContain("编辑任务");
    expect(wrapper.text()).toContain("还没有任务");
    wrapper.unmount();
  });
});
