import { describe, expect, it } from "vitest";
import { tools } from "@/tools/registry";
import { DEFAULT_HIDDEN_TEXT_TOOL_IDS } from "@/tools/toolbarVisibility";

describe("全局文本工具", () => {
  it("去除空格和 Tab 时删除横向空白但保留换行", () => {
    const tool = tools.find((t) => t.id === "text-remove-spaces-tabs");

    expect(tool).toBeDefined();
    expect(tool!.run(" 甲\t乙 \n  丙　丁 ")).toEqual({ ok: true, text: "甲乙\n丙丁" });
  });

  it("行工具兼容 CR-only 换行文档", () => {
    const tool = tools.find((t) => t.id === "lines-sort-asc")!;
    expect(tool.run("b\ra\rc")).toEqual({ ok: true, text: "a\nb\nc" });
  });

  it("自定义分割正则为空或无效时返回错误，而不是空文本", () => {
    const tool = tools.find((t) => t.id === "split-list")!;

    expect(tool.run("甲,乙", { delimiter: "custom", customRegex: "" })).toEqual({
      ok: false,
      error: "请输入自定义分割正则",
    });
    expect(tool.run("甲,乙", { delimiter: "custom", customRegex: "(" })).toEqual({
      ok: false,
      error: "正则表达式无效",
    });
  });

  it("每个工具都有分类，默认隐藏项与工具栏设置一致", () => {
    expect(tools.every((tool) => Boolean(tool.category))).toBe(true);
    expect(tools.filter((tool) => tool.defaultHidden).map((tool) => tool.id)).toEqual(
      DEFAULT_HIDDEN_TEXT_TOOL_IDS,
    );
  });
});
