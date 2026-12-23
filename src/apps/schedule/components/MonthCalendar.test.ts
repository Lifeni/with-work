import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import MonthCalendar from "@/apps/schedule/components/MonthCalendar.vue";
import type { ScheduleEvent } from "@/types";

function makeEvent(id: string, date: string): ScheduleEvent {
  return { id, title: id, date, startTime: "", endTime: "", note: "", createdAt: 0 };
}

describe("MonthCalendar", () => {
  it("展示月历、日程数量并支持选日与切换月份", async () => {
    const wrapper = mount(MonthCalendar, {
      props: {
        selectedDate: "2026-12-18",
        todayKey: "2026-12-18",
        events: [makeEvent("a", "2026-12-18"), makeEvent("b", "2026-12-18")],
      },
    });

    expect(wrapper.text()).toContain("2026年12月");
    const grid = wrapper.get('[role="group"][aria-label="月历"]');
    expect(grid.findAll("button")).toHaveLength(42);
    expect(grid.findAll('button[tabindex="0"]')).toHaveLength(1);
    expect(grid.findAll('button[tabindex="-1"]')).toHaveLength(41);
    const selected = grid.get('button[aria-pressed="true"]');
    expect(selected.attributes("aria-label")).toContain("2 项日程");

    await selected.trigger("keydown", { key: "ArrowRight" });
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-12-19"]);
    expect(wrapper.emitted("select-date")).toBeUndefined();
    await selected.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-12-25"]);

    await wrapper.get('button[aria-label^="2026年12月17日"]').trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-12-17"]);
    expect(wrapper.emitted("select-date")?.at(-1)).toEqual(["2026-12-17"]);

    await wrapper.get('button[aria-label="下个月"]').trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2027-01-18"]);

    await wrapper.get('button[aria-label="上个月"]').trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)).toEqual(["2026-11-18"]);

    const todayButton = wrapper.findAll("button").find((button) => button.text() === "今天");
    await todayButton!.trigger("click");
    expect(wrapper.emitted("update:selectedDate")?.at(-1)?.[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    wrapper.unmount();
  });

  it("以 todayKey 标记今天，并在窄屏限制多日程圆点数量", () => {
    const wrapper = mount(MonthCalendar, {
      props: {
        selectedDate: "2026-12-10",
        todayKey: "2026-12-18",
        events: [
          makeEvent("a", "2026-12-18"),
          makeEvent("b", "2026-12-18"),
          makeEvent("c", "2026-12-18"),
          makeEvent("d", "2026-12-18"),
        ],
      },
    });

    const today = wrapper.get('button[aria-label^="2026年12月18日"]');
    expect(today.attributes("aria-current")).toBe("date");
    expect(today.attributes("aria-pressed")).toBe("false");
    const dots = today.findAll(".rounded-full.bg-primary");
    expect(dots).toHaveLength(3);
    expect(dots[2]?.classes()).toEqual(expect.arrayContaining(["hidden", "sm:block"]));
    wrapper.unmount();
  });
});
