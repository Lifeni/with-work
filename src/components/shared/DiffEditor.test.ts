import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

const mergeMock = vi.hoisted(() => {
  function createView(doc: string) {
    let value = doc;
    return {
      get state() {
        return {
          doc: {
            toString: () => value,
            get length() {
              return value.length;
            },
          },
        };
      },
      dispatch: vi.fn((spec: { changes?: { insert?: string } }) => {
        if (spec.changes?.insert !== undefined) value = spec.changes.insert;
      }),
    };
  }

  return {
    createView,
    instances: [] as Array<{
      a: ReturnType<typeof createView>;
      b: ReturnType<typeof createView>;
      destroy: ReturnType<typeof vi.fn>;
      config: { a: { doc: string }; b: { doc: string } };
    }>,
  };
});

vi.mock("@codemirror/merge", () => ({
  MergeView: class {
    a: ReturnType<typeof mergeMock.createView>;
    b: ReturnType<typeof mergeMock.createView>;
    destroy = vi.fn();
    config: { a: { doc: string }; b: { doc: string } };

    constructor(config: { a: { doc: string }; b: { doc: string } }) {
      this.config = config;
      this.a = mergeMock.createView(config.a.doc);
      this.b = mergeMock.createView(config.b.doc);
      mergeMock.instances.push(this);
    }
  },
}));

import DiffEditor from "@/components/shared/DiffEditor.vue";

beforeEach(() => {
  mergeMock.instances = [];
});

describe("DiffEditor", () => {
  it("用 CodeMirror MergeView 创建双栏只读差异视图并响应内容/主题变化", async () => {
    const wrapper = mount(DiffEditor, {
      props: { original: "左栏", modified: "右栏", theme: "light" },
      attachTo: document.body,
    });
    const merge = mergeMock.instances[0];
    expect(merge.config.a.doc).toBe("左栏");
    expect(merge.config.b.doc).toBe("右栏");

    await wrapper.setProps({ original: "新左栏", theme: "dark" });
    await flushPromises();

    expect(merge.a.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ changes: expect.objectContaining({ insert: "新左栏" }) }),
    );
    expect(merge.a.state.doc.toString()).toBe("新左栏");
    expect(merge.a.dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ effects: expect.anything() }),
    );
    expect(merge.b.dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ effects: expect.anything() }),
    );

    wrapper.unmount();
    expect(merge.destroy).toHaveBeenCalledTimes(1);
  });
});
