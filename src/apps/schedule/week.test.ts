import { describe, expect, it } from "vitest";
import { buildWeekDays, shiftDateKeyByDays } from "./week";

describe("schedule week helpers", () => {
  it("生成周一到周日的一周并标记今天", () => {
    const days = buildWeekDays("2026-12-18", "2026-12-18");
    expect(days.map((day) => day.weekday)).toEqual(["一", "二", "三", "四", "五", "六", "日"]);
    expect(days.map((day) => day.dateKey)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(days.filter((day) => day.isToday)).toHaveLength(1);
  });

  it("跨月、跨年与按天平移保持有效日期", () => {
    expect(buildWeekDays("2026-12-31", "2026-12-31").map((day) => day.dateKey)).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(shiftDateKeyByDays("2026-12-28", -1)).toBe("2026-12-27");
    expect(shiftDateKeyByDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKeyByDays("0001-01-02", -1)).toBe("0001-01-01");
    expect(shiftDateKeyByDays("0001-01-01", -1)).toBe("0001-01-01");
  });
});
