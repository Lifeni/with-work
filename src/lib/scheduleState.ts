import type { ScheduleEvent, SchedulePriority, ScheduleState, ScheduleTask } from "@/types";
import { isValidDateKey, normalizeTime, SCHEDULE_PRIORITIES } from "./schedule";

export const SCHEDULE_EVENT_LIMIT = 1000;
export const SCHEDULE_TASK_LIMIT = 2000;
export const SCHEDULE_TITLE_LIMIT = 120;
export const SCHEDULE_NOTE_LIMIT = 1000;

export function createDefaultScheduleState(): ScheduleState {
  return { events: [], tasks: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeText(value: unknown, limit: number): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function normalizeCreatedAt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : Date.now();
}

function uniqueId(
  preferred: string,
  prefix: string,
  createdAt: number,
  index: number,
  used: Set<string>,
): string {
  let id = preferred;
  let suffix = 0;
  while (!id || used.has(id)) {
    id = `${prefix}-${createdAt}-${index}-${suffix++}`;
  }
  used.add(id);
  return id;
}

function normalizeEvent(raw: unknown, index: number, usedIds: Set<string>): ScheduleEvent | null {
  if (!isRecord(raw)) return null;
  const title = normalizeText(raw.title, SCHEDULE_TITLE_LIMIT);
  const date = raw.date;
  if (!title || !isValidDateKey(date)) return null;
  const startTime = normalizeTime(raw.startTime);
  let endTime = normalizeTime(raw.endTime);
  if (!startTime || (startTime && endTime && endTime <= startTime)) endTime = "";
  const createdAt = normalizeCreatedAt(raw.createdAt);
  return {
    id: uniqueId(normalizeText(raw.id, 120), "schedule-event", createdAt, index, usedIds),
    title,
    date,
    startTime,
    endTime,
    note: normalizeText(raw.note, SCHEDULE_NOTE_LIMIT),
    createdAt,
  };
}

function normalizePriority(value: unknown): SchedulePriority {
  return typeof value === "string" && SCHEDULE_PRIORITIES.includes(value as SchedulePriority)
    ? (value as SchedulePriority)
    : "medium";
}

function normalizeTask(raw: unknown, index: number, usedIds: Set<string>): ScheduleTask | null {
  if (!isRecord(raw)) return null;
  const title = normalizeText(raw.title, SCHEDULE_TITLE_LIMIT);
  if (!title) return null;
  const createdAt = normalizeCreatedAt(raw.createdAt);
  const rawDueDate = raw.dueDate;
  return {
    id: uniqueId(normalizeText(raw.id, 120), "schedule-task", createdAt, index, usedIds),
    title,
    dueDate: isValidDateKey(rawDueDate) ? rawDueDate : "",
    priority: normalizePriority(raw.priority),
    completed: typeof raw.completed === "boolean" ? raw.completed : false,
    createdAt,
  };
}

export function normalizeScheduleState(raw?: unknown): ScheduleState {
  const data = isRecord(raw) ? raw : {};
  const usedEventIds = new Set<string>();
  const events: ScheduleEvent[] = [];
  if (Array.isArray(data.events)) {
    for (const item of data.events) {
      const event = normalizeEvent(item, events.length, usedEventIds);
      if (!event) continue;
      events.push(event);
      if (events.length >= SCHEDULE_EVENT_LIMIT) break;
    }
  }
  const usedTaskIds = new Set<string>();
  const tasks: ScheduleTask[] = [];
  if (Array.isArray(data.tasks)) {
    for (const item of data.tasks) {
      const task = normalizeTask(item, tasks.length, usedTaskIds);
      if (!task) continue;
      tasks.push(task);
      if (tasks.length >= SCHEDULE_TASK_LIMIT) break;
    }
  }
  return { events, tasks };
}
