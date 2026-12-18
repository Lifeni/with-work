import { beforeEach, describe, expect, it } from "vitest";
import { resetStores } from "@/test/resetStores";
import { useScheduleStore } from "@/stores/schedule";
import {
  SCHEDULE_EVENT_LIMIT,
  SCHEDULE_TASK_LIMIT,
  createDefaultScheduleState,
} from "@/lib/scheduleState";
import type { SchedulePriority } from "@/types";

beforeEach(() => {
  resetStores();
});

describe("schedule store", () => {
  it("新增、修改、删除日程并归一化时间", () => {
    const store = useScheduleStore();
    const event = store.addEvent({
      title: " 周会 ",
      date: "2026-12-18",
      startTime: "09:30",
      endTime: "10:30",
      note: " 会议室 ",
    });
    expect(event).toMatchObject({
      title: "周会",
      date: "2026-12-18",
      startTime: "09:30",
      endTime: "10:30",
      note: "会议室",
    });

    store.updateEvent(event!.id, {
      title: "周会改",
      date: "2026-12-19",
      startTime: "10:00",
      endTime: "09:00",
      note: "",
    });
    expect(store.events[0]).toMatchObject({
      title: "周会改",
      date: "2026-12-19",
      startTime: "10:00",
      endTime: "",
    });

    store.removeEvent(event!.id);
    expect(store.events).toEqual([]);
    expect(
      store.addEvent({
        title: "  ",
        date: "2026-12-18",
        startTime: "",
        endTime: "",
        note: "",
      }),
    ).toBeNull();
  });

  it("任务支持新增、编辑、完成切换与删除", () => {
    const store = useScheduleStore();
    const task = store.addTask({
      title: "整理周报",
      dueDate: "2026-12-19",
      priority: "high",
    })!;
    expect(task).toMatchObject({
      title: "整理周报",
      dueDate: "2026-12-19",
      priority: "high",
      completed: false,
    });

    store.updateTask(task.id, { title: "整理周报（终稿）", dueDate: "", priority: "low" });
    expect(store.tasks[0]).toMatchObject({
      title: "整理周报（终稿）",
      dueDate: "",
      priority: "low",
    });

    store.toggleTask(task.id);
    expect(store.tasks[0]?.completed).toBe(true);
    store.toggleTask(task.id);
    expect(store.tasks[0]?.completed).toBe(false);

    store.removeTask(task.id);
    expect(store.tasks).toEqual([]);
  });

  it("快照与整体恢复会归一化并递增恢复修订号", () => {
    const store = useScheduleStore();
    store.addEvent({
      title: "日程",
      date: "2026-12-18",
      startTime: "",
      endTime: "",
      note: "",
    });
    const snapshot = store.snapshot();
    expect(snapshot.events).toHaveLength(1);

    const before = store.restoreRevision;
    store.replaceAll({
      events: [{ ...snapshot.events[0]!, date: "2026-02-30" }],
      tasks: [
        {
          id: "",
          title: "任务",
          dueDate: "",
          priority: "high",
          completed: true,
          createdAt: 1,
        },
      ],
    });
    expect(store.restoreRevision).toBe(before + 1);
    expect(store.events).toEqual([]);
    expect(store.tasks).toHaveLength(1);

    store.replaceAll(createDefaultScheduleState());
    expect(store.events).toEqual([]);
    expect(store.tasks).toEqual([]);
  });

  it("达到数量上限后拒绝新增", () => {
    const store = useScheduleStore();
    store.replaceAll({
      events: Array.from({ length: SCHEDULE_EVENT_LIMIT }, (_, index) => ({
        id: `e${index}`,
        title: "日程",
        date: "2026-12-18",
        startTime: "",
        endTime: "",
        note: "",
        createdAt: index,
      })),
      tasks: Array.from({ length: SCHEDULE_TASK_LIMIT }, (_, index) => ({
        id: `t${index}`,
        title: "任务",
        dueDate: "",
        priority: "medium" as const,
        completed: false,
        createdAt: index,
      })),
    });

    expect(
      store.addEvent({
        title: "超出",
        date: "2026-12-18",
        startTime: "",
        endTime: "",
        note: "",
      }),
    ).toBeNull();
    expect(store.addTask({ title: "超出", dueDate: "", priority: "medium" })).toBeNull();
  });

  it("拒绝非法日期、空标题与非法优先级", () => {
    const store = useScheduleStore();
    expect(
      store.addEvent({
        title: "非法日期",
        date: "2026-02-30",
        startTime: "",
        endTime: "",
        note: "",
      }),
    ).toBeNull();

    const event = store.addEvent({
      title: "有效日程",
      date: "2026-12-18",
      startTime: "",
      endTime: "",
      note: "",
    })!;
    store.updateEvent(event.id, {
      title: "不应写入",
      date: "2026-13-01",
      startTime: "",
      endTime: "",
      note: "",
    });
    expect(store.events[0]?.title).toBe("有效日程");
    store.updateEvent(event.id, {
      title: "   ",
      date: "2026-12-19",
      startTime: "",
      endTime: "",
      note: "",
    });
    expect(store.events[0]?.title).toBe("有效日程");

    expect(
      store.addTask({ title: "非法截止日", dueDate: "2026-02-30", priority: "high" }),
    ).toBeNull();
    expect(
      store.addTask({
        title: "非法优先级",
        dueDate: "",
        priority: "urgent" as SchedulePriority,
      }),
    ).toBeNull();

    const task = store.addTask({ title: "有效任务", dueDate: "2026-12-19", priority: "high" })!;
    store.updateTask(task.id, {
      title: "不应写入",
      dueDate: "2026-02-30",
      priority: "low",
    });
    expect(store.tasks[0]?.title).toBe("有效任务");
    store.updateTask(task.id, {
      title: "不应写入",
      dueDate: "",
      priority: "urgent" as SchedulePriority,
    });
    expect(store.tasks[0]?.title).toBe("有效任务");
    store.updateTask(task.id, { title: "  ", dueDate: "", priority: "low" });
    expect(store.tasks[0]?.title).toBe("有效任务");
  });
});
