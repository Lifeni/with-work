import { describe, expect, it } from "vitest";
import { createMockEditor } from "./mockEditor";

describe("createMockEditor", () => {
  it("换绑文档后读写跟随当前文档", () => {
    const first = createMockEditor("A 的内容");
    const second = createMockEditor("B 的内容");
    expect(first.getValue()).toBe("A 的内容");

    first.swapDocument(second.document);

    expect(first.currentDocument()).toBe(second.document);
    expect(first.getValue()).toBe("B 的内容");

    first.setValue("B 的新内容");
    expect(second.getValue()).toBe("B 的新内容");
  });

  it("findMatches 正确处理正则忽略大小写与结果上限", () => {
    const mock = createMockEditor("A a A a");

    expect(mock.document.findMatches("a", true, true, false, null, true, 3)).toHaveLength(3);
    expect(mock.document.findMatches("a", true, true, true, null, true, 10)).toHaveLength(2);
  });
});
