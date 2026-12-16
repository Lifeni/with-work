import { describe, expect, it } from "vitest";
import {
  parseReplaceRuleItems,
  parseSortTemplateItems,
  parseStagingItems,
  parseTextTemplateItems,
  parseWorkspaceItems,
} from "./importValidation";

describe("导入数据校验", () => {
  it("缺失的可选集合按空数组处理", () => {
    expect(parseStagingItems(undefined)).toEqual({ ok: true, data: [] });
    expect(parseReplaceRuleItems(null)).toEqual({ ok: true, data: [] });
    expect(parseSortTemplateItems(undefined)).toEqual({ ok: true, data: [] });
    expect(parseTextTemplateItems(undefined)).toEqual({ ok: true, data: [] });
  });

  it("为缺失或重复的 id 生成稳定可用的唯一标识", () => {
    const result = parseReplaceRuleItems([
      { id: "same", find: "a" },
      { id: "same", find: "b" },
      { find: "c" },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(new Set(result.data.map((rule) => rule.id)).size).toBe(3);
    expect(result.data.every((rule) => rule.id.length > 0)).toBe(true);
  });

  it("补全规则的可选字段并保留大小写选项", () => {
    const result = parseReplaceRuleItems([
      { id: "r1", find: "foo", replace: "bar", matchCase: true },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data[0]).toMatchObject({
      id: "r1",
      name: "foo",
      find: "foo",
      replace: "bar",
      isRegex: false,
      matchCase: true,
    });
  });

  it("拒绝缺少必要字段的规则、模板与暂存条目", () => {
    expect(parseReplaceRuleItems([{ id: "r1", name: "无查找内容" }]).ok).toBe(false);
    expect(parseSortTemplateItems([{ id: "t1", name: "坏模板", items: "不是数组" }]).ok).toBe(
      false,
    );
    expect(parseTextTemplateItems([{ id: "tt1", name: "坏模板", text: 1 }]).ok).toBe(false);
    expect(parseStagingItems([{ id: "s1", text: "   " }]).ok).toBe(false);
  });

  it("清洗暂存文本并补全时间戳", () => {
    const result = parseStagingItems([{ id: "s1", text: "  内容  " }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data[0].text).toBe("内容");
    expect(Number.isFinite(result.data[0].createdAt)).toBe(true);
  });

  it("校验工作区条目并为重复 ID 重新生成唯一标识", () => {
    const duplicate = parseWorkspaceItems([
      { id: "same", name: "一", left: "甲" },
      { id: "same", name: "二", right: "乙" },
    ]);
    expect(duplicate.ok).toBe(true);
    if (!duplicate.ok) return;
    expect(new Set(duplicate.data.map((workspace) => workspace.id)).size).toBe(2);

    expect(parseWorkspaceItems([{ id: "w1" }, null]).ok).toBe(false);
  });
});
