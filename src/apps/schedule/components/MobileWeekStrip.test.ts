import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import MobileWeekStrip from "./MobileWeekStrip.vue";
import type { ScheduleEvent } from "@/types";

function makeEvent(id: string, date: string): ScheduleEvent {
  return { id, title: id, date, startTime: "", endTime: "", note: "", createdAt: 0 };
}

describe("MobileWeekStrip", () => {
  it("显示一周日期、日程圆点并支持选日、切周与打开月历", async () => {
    const wrapper = mount(MobileWeekStrip, {
      props: {
        selectedDate: "2026-12-18",
        todayKey: "2026-12-18",
        events: [makeEvent("a", "2026-12-18"), makeEvent("b", "2026-12-18")],
      },
    });

    expect(wrapper.text()).toContain("2026年12月");
    const week = wrapper.get('[role="group"][aria-label="一周日期"]');
    expect(week.findAll("button")).toHaveLength(7);
    const today = week.get('button[aria-current="date"]');
    expect(today.attributes("aria-pressed")).toBe("true");
    expect(today.attributes("aria-label")).toContain("2 项日程");
    expect(today.find(".rounded-full.bg-primary").exists()).toBe(true);

    await week.get('button[aria-label^="2026年12月19日"]').trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-12-19"]);

    await wrapper.get('button[aria-label="上一周"]').trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-12-11"]);
    await wrapper.get('button[aria-label="下一周"]').trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-12-25"]);

    const calendarButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("月历"));
    await calendarButton!.trigger("click");
    expect(wrapper.emitted("open-calendar")).toHaveLength(1);
    wrapper.unmount();
  });
});
