import { dateKeyFromParts, getTodayKey, parseDateKey } from "@/lib/schedule";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;

export interface WeekDay {
  dateKey: string;
  day: number;
  weekday: string;
  isToday: boolean;
}

function createLocalDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, monthIndex, day);
  return date;
}

function currentDateParts(dateKey: string) {
  return parseDateKey(dateKey) ?? parseDateKey(getTodayKey())!;
}

export function shiftDateKeyByDays(dateKey: string, delta: number): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return dateKey;
  const date = createLocalDate(parts.year, parts.month - 1, parts.day + delta);
  const year = date.getFullYear();
  if (year < 1 || year > 9999) return dateKey;
  return dateKeyFromParts(year, date.getMonth(), date.getDate());
}

/** 返回包含 dateKey 的周一到周日 7 天 */
export function buildWeekDays(dateKey: string, todayKey: string): WeekDay[] {
  const parts = currentDateParts(dateKey);
  const date = createLocalDate(parts.year, parts.month - 1, parts.day);
  const mondayOffset = (date.getDay() + 6) % 7;
  return WEEKDAYS.map((weekday, index) => {
    const cell = createLocalDate(parts.year, parts.month - 1, parts.day - mondayOffset + index);
    const year = cell.getFullYear();
    const key =
      year < 1 || year > 9999 ? "" : dateKeyFromParts(year, cell.getMonth(), cell.getDate());
    return {
      dateKey: key,
      day: cell.getDate(),
      weekday,
      isToday: key === todayKey,
    };
  });
}
