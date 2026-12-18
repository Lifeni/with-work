import type { ScheduleEvent, SchedulePriority, ScheduleTask } from "@/types";

export const SCHEDULE_PRIORITIES: readonly SchedulePriority[] = ["high", "medium", "low"];

export const SCHEDULE_PRIORITY_LABELS: Record<SchedulePriority, string> = {
  high: "高",
  medium: "中",
  low: "低",
};

export interface CalendarCell {
  dateKey: string;
  day: number;
  inCurrentMonth: boolean;
}

const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;
const PRIORITY_ORDER: Record<SchedulePriority, number> = { high: 0, medium: 1, low: 2 };

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** 用本地正午构造日期，避开 0–99 年被 Date 构造器映射到 1900+ 以及夏令时跨日问题 */
function createLocalDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, monthIndex, day);
  return date;
}

export function dateKeyFromParts(year: number, monthIndex: number, day: number): string {
  const date = createLocalDate(year, monthIndex, day);
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getTodayKey(now: Date = new Date()): string {
  return dateKeyFromParts(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseDateKey(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = createLocalDate(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && parseDateKey(value) !== null;
}

export function shiftDateKeyByMonth(dateKey: string, delta: number): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return getTodayKey();
  const target = createLocalDate(parts.year, parts.month - 1 + delta, 1);
  const targetYear = target.getFullYear();
  if (targetYear < 1 || targetYear > 9999) return dateKey;
  const lastDay = createLocalDate(targetYear, target.getMonth() + 1, 0).getDate();
  return dateKeyFromParts(targetYear, target.getMonth(), Math.min(parts.day, lastDay));
}

export function formatMonthLabel(dateKey: string): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return "";
  return `${parts.year}年${parts.month}月`;
}

export function formatDateLabel(dateKey: string): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return dateKey;
  const weekday = createLocalDate(parts.year, parts.month - 1, parts.day).getDay();
  return `${parts.year}年${parts.month}月${parts.day}日 ${WEEKDAY_LABELS[weekday]}`;
}

export function formatCompactDate(
  dateKey: string,
  referenceDateKey: string = getTodayKey(),
): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return dateKey;
  const reference = parseDateKey(referenceDateKey);
  const prefix = reference && reference.year !== parts.year ? `${parts.year}年` : "";
  return `${prefix}${parts.month}月${parts.day}日`;
}

/** 月历固定 6 行 × 7 列，周一为每周第一天 */
export function buildMonthCells(dateKey: string): CalendarCell[] {
  const parts = parseDateKey(dateKey) ?? parseDateKey(getTodayKey())!;
  const firstDate = createLocalDate(parts.year, parts.month - 1, 1);
  const firstWeekday = (firstDate.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index++) {
    const date = createLocalDate(parts.year, parts.month - 1, 1 - firstWeekday + index);
    const year = date.getFullYear();
    if (year < 1 || year > 9999) {
      cells.push({ dateKey: "", day: 0, inCurrentMonth: false });
      continue;
    }
    cells.push({
      dateKey: dateKeyFromParts(year, date.getMonth(), date.getDate()),
      day: date.getDate(),
      inCurrentMonth: year === parts.year && date.getMonth() === parts.month - 1,
    });
  }
  return cells;
}

export function isValidTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function normalizeTime(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return isValidTime(trimmed) ? trimmed : "";
}

export function formatEventTime(event: Pick<ScheduleEvent, "startTime" | "endTime">): string {
  if (!event.startTime) return "全天";
  return event.endTime ? `${event.startTime}–${event.endTime}` : `${event.startTime} 起`;
}

export function sortEventsByTime(events: readonly ScheduleEvent[]): ScheduleEvent[] {
  return [...events].sort((a, b) => {
    if (a.startTime !== b.startTime) {
      if (!a.startTime) return -1;
      if (!b.startTime) return 1;
      return a.startTime.localeCompare(b.startTime);
    }
    const end = a.endTime.localeCompare(b.endTime);
    if (end !== 0) return end;
    return a.createdAt - b.createdAt;
  });
}

function compareDueDates(a: string, b: string): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b);
}

export function sortTasks(tasks: readonly ScheduleTask[]): ScheduleTask[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
    const due = compareDueDates(a.dueDate, b.dueDate);
    if (due !== 0) return due;
    const priority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (priority !== 0) return priority;
    return b.createdAt - a.createdAt;
  });
}

export function isTaskOverdue(task: ScheduleTask, todayKey: string): boolean {
  return !task.completed && task.dueDate !== "" && task.dueDate < todayKey;
}
