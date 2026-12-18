import { ref } from "vue";
import { defineStore } from "pinia";
import {
  SCHEDULE_EVENT_LIMIT,
  SCHEDULE_NOTE_LIMIT,
  SCHEDULE_TASK_LIMIT,
  SCHEDULE_TITLE_LIMIT,
  createDefaultScheduleState,
  normalizeScheduleState,
} from "@/lib/scheduleState";
import { isValidDateKey, normalizeTime, SCHEDULE_PRIORITIES } from "@/lib/schedule";
import { uid } from "@/lib/utils";
import type { ScheduleEvent, SchedulePriority, ScheduleState, ScheduleTask } from "@/types";

export interface ScheduleEventInput {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  note: string;
}

export interface ScheduleTaskInput {
  title: string;
  dueDate: string;
  priority: SchedulePriority;
}

export const useScheduleStore = defineStore("schedule", () => {
  const initial = createDefaultScheduleState();
  const events = ref<ScheduleEvent[]>([...initial.events]);
  const tasks = ref<ScheduleTask[]>([...initial.tasks]);
  const restoreRevision = ref(0);

  function addEvent(input: ScheduleEventInput): ScheduleEvent | null {
    if (events.value.length >= SCHEDULE_EVENT_LIMIT) return null;
    const title = input.title.trim().slice(0, SCHEDULE_TITLE_LIMIT);
    if (!title || !isValidDateKey(input.date)) return null;
    const startTime = normalizeTime(input.startTime);
    const endTime = startTime ? normalizeTime(input.endTime) : "";
    const event: ScheduleEvent = {
      id: uid(),
      title,
      date: input.date,
      startTime,
      endTime: startTime && endTime > startTime ? endTime : "",
      note: input.note.trim().slice(0, SCHEDULE_NOTE_LIMIT),
      createdAt: Date.now(),
    };
    events.value = [...events.value, event];
    return event;
  }

  function updateEvent(id: string, input: ScheduleEventInput): void {
    const title = input.title.trim().slice(0, SCHEDULE_TITLE_LIMIT);
    if (!title || !isValidDateKey(input.date)) return;
    const startTime = normalizeTime(input.startTime);
    const endTime = startTime ? normalizeTime(input.endTime) : "";
    events.value = events.value.map((event) =>
      event.id === id
        ? {
            ...event,
            title,
            date: input.date,
            startTime,
            endTime: startTime && endTime > startTime ? endTime : "",
            note: input.note.trim().slice(0, SCHEDULE_NOTE_LIMIT),
          }
        : event,
    );
  }

  function removeEvent(id: string): void {
    events.value = events.value.filter((event) => event.id !== id);
  }

  function addTask(input: ScheduleTaskInput): ScheduleTask | null {
    if (tasks.value.length >= SCHEDULE_TASK_LIMIT) return null;
    const title = input.title.trim().slice(0, SCHEDULE_TITLE_LIMIT);
    if (
      !title ||
      (input.dueDate !== "" && !isValidDateKey(input.dueDate)) ||
      !SCHEDULE_PRIORITIES.includes(input.priority)
    ) {
      return null;
    }
    const task: ScheduleTask = {
      id: uid(),
      title,
      dueDate: input.dueDate,
      priority: input.priority,
      completed: false,
      createdAt: Date.now(),
    };
    tasks.value = [...tasks.value, task];
    return task;
  }

  function updateTask(id: string, input: ScheduleTaskInput): void {
    const title = input.title.trim().slice(0, SCHEDULE_TITLE_LIMIT);
    if (
      !title ||
      (input.dueDate !== "" && !isValidDateKey(input.dueDate)) ||
      !SCHEDULE_PRIORITIES.includes(input.priority)
    ) {
      return;
    }
    tasks.value = tasks.value.map((task) =>
      task.id === id ? { ...task, title, dueDate: input.dueDate, priority: input.priority } : task,
    );
  }

  function toggleTask(id: string): void {
    tasks.value = tasks.value.map((task) =>
      task.id === id ? { ...task, completed: !task.completed } : task,
    );
  }

  function removeTask(id: string): void {
    tasks.value = tasks.value.filter((task) => task.id !== id);
  }

  function snapshot(): ScheduleState {
    return normalizeScheduleState({ events: events.value, tasks: tasks.value });
  }

  function replaceAll(state: ScheduleState): void {
    const normalized = normalizeScheduleState(state);
    events.value = [...normalized.events];
    tasks.value = [...normalized.tasks];
    restoreRevision.value += 1;
  }

  return {
    events,
    tasks,
    restoreRevision,
    addEvent,
    updateEvent,
    removeEvent,
    addTask,
    updateTask,
    toggleTask,
    removeTask,
    snapshot,
    replaceAll,
  };
});
