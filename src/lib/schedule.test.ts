import { describe, expect, it } from "vitest";
import {
  buildMonthCells,
  dateKeyFromParts,
  formatCompactDate,
  formatDateLabel,
  formatEventTime,
  formatMonthLabel,
  getTodayKey,
  isTaskOverdue,
  isValidDateKey,
  isValidTime,
  normalizeTime,
  parseDateKey,
  shiftDateKeyByMonth,
  sortEventsByTime,
  sortTasks,
} from "./schedule";
import type { ScheduleEvent, ScheduleTask } from "@/types";

function makeEvent(id: string, startTime: string, endTime: string, createdAt = 0): ScheduleEvent {
  return { id, title: id, date: "2026-12-18", startTime, endTime, note: "", createdAt };
}

function makeTask(id: string, overrides: Partial<ScheduleTask> = {}): ScheduleTask {
  return {
    id,
    title: id,
    dueDate: "",
    priority: "medium",
    completed: false,
    createdAt: 0,
    ...overrides,
  };
}

describe("日程日期与时间工具", () => {
  it("本地日期 key 往返并拒绝非法日期", () => {
    expect(dateKeyFromParts(2026, 11, 18)).toBe("2026-12-18");
    expect(isValidDateKey("2026-12-18")).toBe(true);
    expect(isValidDateKey("2024-02-29")).toBe(true);
    expect(isValidDateKey("2026-02-29")).toBe(false);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    expect(isValidDateKey("2026-1-1")).toBe(false);
    expect(isValidDateKey(20261218)).toBe(false);
    expect(parseDateKey("2026-12-18")).toEqual({ year: 2026, month: 12, day: 18 });
    expect(getTodayKey(new Date(2026, 11, 18, 23, 59))).toBe("2026-12-18");
  });

  it("按月平移日期时夹紧到目标月天数", () => {
    expect(shiftDateKeyByMonth("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftDateKeyByMonth("2024-01-31", 1)).toBe("2024-02-29");
    expect(shiftDateKeyByMonth("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftDateKeyByMonth("2026-12-18", 1)).toBe("2027-01-18");
  });

  it("正确处理 0001–0099 年日期并限制越界月份", () => {
    expect(dateKeyFromParts(1, 0, 1)).toBe("0001-01-01");
    expect(parseDateKey("0001-01-01")).toEqual({ year: 1, month: 1, day: 1 });
    expect(formatDateLabel("0001-01-01")).toBe("1年1月1日 周一");
    expect(shiftDateKeyByMonth("0099-12-31", 1)).toBe("0100-01-31");
    expect(shiftDateKeyByMonth("0001-01-15", -1)).toBe("0001-01-15");
    expect(buildMonthCells("0001-01-01")[0]?.dateKey).toBe("0001-01-01");
    expect(shiftDateKeyByMonth("9999-12-31", 1)).toBe("9999-12-31");
    const boundaryCells = buildMonthCells("9999-12-31");
    expect(boundaryCells).toHaveLength(42);
    expect(boundaryCells.filter((cell) => cell.inCurrentMonth)).toHaveLength(31);
    expect(boundaryCells.every((cell) => cell.dateKey === "" || isValidDateKey(cell.dateKey))).toBe(
      true,
    );
  });

  it("月历固定 6 行 42 格，周一开始并标记跨月日期", () => {
    const cells = buildMonthCells("2026-12-18");
    expect(cells).toHaveLength(42);
    expect(cells[0]?.dateKey).toBe("2026-11-30");
    expect(cells[0]?.inCurrentMonth).toBe(false);
    expect(cells[1]?.dateKey).toBe("2026-12-01");
    expect(cells[1]?.inCurrentMonth).toBe(true);
    expect(cells.filter((cell) => cell.inCurrentMonth)).toHaveLength(31);
    expect(cells[41]?.dateKey).toBe("2027-01-10");
  });

  it("格式化月份、日期与时间段", () => {
    expect(formatMonthLabel("2026-12-18")).toBe("2026年12月");
    expect(formatDateLabel("2026-12-18")).toBe("2026年12月18日 周五");
    expect(formatCompactDate("2026-12-18", "2026-12-18")).toBe("12月18日");
    expect(formatCompactDate("2027-01-03", "2026-12-18")).toBe("2027年1月3日");
    expect(formatEventTime({ startTime: "", endTime: "" })).toBe("全天");
    expect(formatEventTime({ startTime: "09:30", endTime: "" })).toBe("09:30 起");
    expect(formatEventTime({ startTime: "09:30", endTime: "11:00" })).toBe("09:30–11:00");
  });

  it("校验并归一化 HH:mm 时间", () => {
    expect(isValidTime("09:30")).toBe(true);
    expect(isValidTime("23:59")).toBe(true);
    expect(isValidTime("24:00")).toBe(false);
    expect(isValidTime("9:30")).toBe(false);
    expect(normalizeTime(" 08:05 ")).toBe("08:05");
    expect(normalizeTime("bad")).toBe("");
    expect(normalizeTime(undefined)).toBe("");
  });

  it("日程按全天优先与时间排序，任务按完成状态、截止日与优先级排序", () => {
    const events = [
      makeEvent("late", "10:00", ""),
      makeEvent("allDay", "", ""),
      makeEvent("earlyLong", "09:00", "09:30"),
      makeEvent("earlyShort", "09:00", "09:15"),
    ];
    expect(sortEventsByTime(events).map((event) => event.id)).toEqual([
      "allDay",
      "earlyShort",
      "earlyLong",
      "late",
    ]);

    const tasks = [
      makeTask("done", { completed: true, dueDate: "2026-12-01" }),
      makeTask("noDueLow", { priority: "low" }),
      makeTask("noDueHigh", { priority: "high" }),
      makeTask("dueLater", { dueDate: "2026-12-20" }),
      makeTask("dueEarlierLow", { dueDate: "2026-12-18", priority: "low" }),
      makeTask("dueEarlierHigh", { dueDate: "2026-12-18", priority: "high" }),
    ];
    expect(sortTasks(tasks).map((task) => task.id)).toEqual([
      "dueEarlierHigh",
      "dueEarlierLow",
      "dueLater",
      "noDueHigh",
      "noDueLow",
      "done",
    ]);
  });

  it("仅未完成且早于今天的任务算逾期", () => {
    expect(isTaskOverdue(makeTask("a", { dueDate: "2026-12-17" }), "2026-12-18")).toBe(true);
    expect(
      isTaskOverdue(makeTask("b", { dueDate: "2026-12-17", completed: true }), "2026-12-18"),
    ).toBe(false);
    expect(isTaskOverdue(makeTask("c", { dueDate: "2026-12-18" }), "2026-12-18")).toBe(false);
    expect(isTaskOverdue(makeTask("d", { dueDate: "2026-12-19" }), "2026-12-18")).toBe(false);
    expect(isTaskOverdue(makeTask("e"), "2026-12-18")).toBe(false);
  });
});
