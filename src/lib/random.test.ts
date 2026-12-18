import { describe, expect, it } from "vitest";
import { createGroups, pickUnique, randomInt, shuffle, uniqueRandomInts } from "./random";

describe("随机算法", () => {
  it("生成闭区间随机整数并校验范围", () => {
    expect(randomInt(7, 7)).toBe(7);
    for (let index = 0; index < 100; index++) {
      const value = randomInt(-3, 5);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(-3);
      expect(value).toBeLessThanOrEqual(5);
    }
    expect(() => randomInt(5, 3)).toThrow("最大值不能小于最小值");
    expect(() => randomInt(0.5, 3)).toThrow("安全整数");
  });

  it("Fisher–Yates 洗牌返回新数组且可按注入序列重现", () => {
    const source = ["a", "b", "c"];
    const calls: Array<[number, number]> = [];
    const targets = [1, 0];
    const result = shuffle(source, (min, max) => {
      calls.push([min, max]);
      return targets.shift() ?? 0;
    });

    expect(result).toEqual(["c", "a", "b"]);
    expect(source).toEqual(["a", "b", "c"]);
    expect(calls).toEqual([
      [0, 2],
      [0, 1],
    ]);
  });

  it("不放回抽取且不重复结果", () => {
    expect(pickUnique(["a", "b", "c"], 2)).toHaveLength(2);
    expect(pickUnique(["a", "b"], 5)).toHaveLength(2);

    const draws = [1, 1, 3, 2];
    const numbers = uniqueRandomInts(1, 3, 3, () => draws.shift() ?? 1);
    expect(numbers).toEqual([1, 3, 2]);
  });

  it("分组人数均衡且保留全部项目", () => {
    const groups = createGroups(["1", "2", "3", "4", "5"], 2, () => 0);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.length).sort()).toEqual([2, 3]);
    expect(groups.flat().sort()).toEqual(["1", "2", "3", "4", "5"]);
  });
});
