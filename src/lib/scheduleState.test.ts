import { describe, expect, it } from "vitest";
import {
  SCHEDULE_EVENT_LIMIT,
  SCHEDULE_NOTE_LIMIT,
  SCHEDULE_TASK_LIMIT,
  SCHEDULE_TITLE_LIMIT,
  createDefaultScheduleState,
  normalizeScheduleState,
} from "./scheduleState";

describe("日程任务状态归一化", () => {
  it("缺失或损坏的数据回落空状态", () => {
    expect(normalizeScheduleState(undefined)).toEqual(createDefaultScheduleState());
    expect(normalizeScheduleState({ events: "bad", tasks: {} })).toEqual(
      createDefaultScheduleState(),
    );
  });

  it("清洗日程字段、时间与重复 ID", () => {
    const normalized = normalizeScheduleState({
      events: [
        {
          id: "same",
          title: `  ${"长".repeat(SCHEDULE_TITLE_LIMIT + 10)}  `,
          date: "2026-12-18",
          startTime: "09:30",
          endTime: "08:00",
          note: "x".repeat(SCHEDULE_NOTE_LIMIT + 5),
          createdAt: 1,
        },
        {
          id: "same",
          title: "全天",
          date: "2026-12-19",
          startTime: "",
          endTime: "10:00",
          note: 12,
          createdAt: 2,
        },
        {
          id: "bad-time",
          title: "坏时间",
          date: "2026-12-20",
          startTime: "25:00",
          endTime: "10:00",
          createdAt: 3,
        },
        { id: "bad-date", title: "坏日期", date: "2026-02-30" },
        { id: "no-title", title: " ", date: "2026-12-18" },
        null,
      ],
    });

    expect(normalized.events).toHaveLength(3);
    expect(normalized.events[0]).toMatchObject({
      id: "same",
      date: "2026-12-18",
      startTime: "09:30",
      endTime: "",
    });
    expect(normalized.events[0]?.title).toHaveLength(SCHEDULE_TITLE_LIMIT);
    expect(normalized.events[0]?.note).toHaveLength(SCHEDULE_NOTE_LIMIT);
    expect(normalized.events[1]).toMatchObject({
      title: "全天",
      date: "2026-12-19",
      startTime: "",
      endTime: "",
      note: "",
    });
    expect(normalized.events[1]?.id).not.toBe("same");
    expect(normalized.events[2]).toMatchObject({
      title: "坏时间",
      startTime: "",
      endTime: "",
    });
    expect(new Set(normalized.events.map((event) => event.id)).size).toBe(3);
  });

  it("清洗任务字段与优先级", () => {
    const normalized = normalizeScheduleState({
      tasks: [
        {
          id: "same",
          title: "  写周报  ",
          dueDate: "2026-12-19",
          priority: "high",
          completed: true,
          createdAt: 10,
        },
        {
          id: "same",
          title: `任务${"长".repeat(SCHEDULE_TITLE_LIMIT)}`,
          dueDate: "bad",
          priority: "urgent",
          completed: "yes",
          createdAt: 20,
        },
        { id: "empty", title: "" },
        null,
      ],
    });

    expect(normalized.tasks).toHaveLength(2);
    expect(normalized.tasks[0]).toMatchObject({
      id: "same",
      title: "写周报",
      dueDate: "2026-12-19",
      priority: "high",
      completed: true,
      createdAt: 10,
    });
    expect(normalized.tasks[1]).toMatchObject({
      dueDate: "",
      priority: "medium",
      completed: false,
      createdAt: 20,
    });
    expect(normalized.tasks[1]?.title).toHaveLength(SCHEDULE_TITLE_LIMIT);
    expect(new Set(normalized.tasks.map((task) => task.id)).size).toBe(2);
  });

  it("限制日程与任务数量", () => {
    const events = Array.from({ length: SCHEDULE_EVENT_LIMIT + 5 }, (_, index) => ({
      id: `e${index}`,
      title: "事件",
      date: "2026-12-18",
      startTime: "",
      endTime: "",
      note: "",
      createdAt: index,
    }));
    const tasks = Array.from({ length: SCHEDULE_TASK_LIMIT + 5 }, (_, index) => ({
      id: `t${index}`,
      title: "任务",
      dueDate: "",
      priority: "medium",
      completed: false,
      createdAt: index,
    }));

    const normalized = normalizeScheduleState({ events, tasks });
    expect(normalized.events).toHaveLength(SCHEDULE_EVENT_LIMIT);
    expect(normalized.tasks).toHaveLength(SCHEDULE_TASK_LIMIT);
  });
});
