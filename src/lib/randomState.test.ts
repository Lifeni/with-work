import { describe, expect, it } from "vitest";
import {
  RANDOM_HISTORY_LIMIT,
  RANDOM_LIST_LIMIT,
  RANDOM_WHEEL_OPTION_LIMIT,
  createDefaultRandomState,
  normalizeRandomState,
} from "./randomState";

describe("随机工具状态归一化", () => {
  it("缺失或损坏的数据回落默认值", () => {
    expect(normalizeRandomState(undefined)).toEqual(createDefaultRandomState());
    const normalized = normalizeRandomState({
      wheelOptions: "bad",
      numberMin: 100,
      numberMax: 1,
      numberCount: 0,
      numberSort: "random",
      shuffleGroupValue: 99999,
      history: "bad",
    });
    expect(normalized.wheelOptions).toEqual(createDefaultRandomState().wheelOptions);
    expect(normalized.numberMin).toBe(100);
    expect(normalized.numberMax).toBe(100);
    expect(normalized.numberCount).toBe(1);
    expect(normalized.numberSort).toBe("none");
    expect(normalized.shuffleGroupValue).toBe(1000);
    expect(normalized.history).toEqual([]);
  });

  it("清理失效的已抽结果并限制历史长度", () => {
    const history = Array.from({ length: 70 }, (_, index) => ({
      id: `h${index}`,
      tool: index % 2 === 0 ? "wheel" : "pick",
      summary: `结果 ${index}`,
      createdAt: index,
    }));
    const normalized = normalizeRandomState({
      wheelOptions: ["甲", "乙"],
      wheelPicked: ["甲", "已删除"],
      pickNames: ["A"],
      pickPicked: ["A", "B"],
      history,
    });

    expect(normalized.wheelPicked).toEqual(["甲"]);
    expect(normalized.pickPicked).toEqual(["A"]);
    expect(normalized.history).toHaveLength(RANDOM_HISTORY_LIMIT);
  });

  it("备份导入时去重候选项、限制列表并保留合法安全整数", () => {
    const normalized = normalizeRandomState({
      wheelOptions: [
        "甲",
        "甲",
        "乙",
        ...Array.from({ length: 30 }, (_, index) => `转盘 ${index}`),
      ],
      wheelPicked: ["甲", "甲", "不存在"],
      pickNames: [...Array.from({ length: 230 }, (_, index) => `候选 ${index}`), "候选 0"],
      pickPicked: ["候选 0", "候选 0", "不存在"],
      shuffleItems: ["重复", "重复", ...Array.from({ length: 210 }, (_, index) => `项目 ${index}`)],
      numberMin: -100_000_000_000_000,
      numberMax: 100_000_000_000_000,
      history: [
        { id: "dup", tool: "wheel", summary: "一", createdAt: 1 },
        { id: "dup", tool: "numbers", summary: "二", createdAt: 2 },
      ],
    });

    expect(normalized.wheelOptions).toHaveLength(RANDOM_WHEEL_OPTION_LIMIT);
    expect(new Set(normalized.wheelOptions).size).toBe(RANDOM_WHEEL_OPTION_LIMIT);
    expect(normalized.wheelPicked).toEqual(["甲"]);
    expect(normalized.pickNames).toHaveLength(RANDOM_LIST_LIMIT);
    expect(new Set(normalized.pickNames).size).toBe(RANDOM_LIST_LIMIT);
    expect(normalized.pickPicked).toEqual(["候选 0"]);
    expect(normalized.shuffleItems).toHaveLength(RANDOM_LIST_LIMIT);
    expect(normalized.shuffleItems.slice(0, 2)).toEqual(["重复", "重复"]);
    expect(normalized.numberMin).toBe(-100_000_000_000_000);
    expect(normalized.numberMax).toBe(100_000_000_000_000);
    expect(normalized.history[0]?.id).not.toBe(normalized.history[1]?.id);

    const clamped = normalizeRandomState({ numberMin: -1e30, numberMax: 1e30 });
    expect(clamped.numberMin).toBe(Number.MIN_SAFE_INTEGER);
    expect(clamped.numberMax).toBe(Number.MAX_SAFE_INTEGER);
  });
});
