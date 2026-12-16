import { describe, expect, it } from "vitest";
import { createMockEditor } from "./mockEditor";

describe("createMockEditor", () => {
  it("换绑 Model 后读写跟随当前 Model（与真实 Monaco 一致）", () => {
    const first = createMockEditor("A 的内容");
    const second = createMockEditor("B 的内容");
    expect(first.getValue()).toBe("A 的内容");

    first.swapModel(second.model);

    expect(first.currentModel()).toBe(second.model);
    expect(first.getValue()).toBe("B 的内容");

    first.setValue("B 的新内容");
    expect(second.getValue()).toBe("B 的新内容");
  });

  it("findMatches 正确处理正则忽略大小写与结果上限", () => {
    const mock = createMockEditor("A a A a");

    expect(mock.model.findMatches("a", true, true, false, null, true, 3)).toHaveLength(3);
    expect(mock.model.findMatches("a", true, true, true, null, true, 10)).toHaveLength(2);
  });
});
