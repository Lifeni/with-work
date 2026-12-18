import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetStores } from "@/test/resetStores";
import { useWorkspaceStore } from "@/stores/workspace";

beforeEach(() => {
  resetStores();
});

describe("workspace store", () => {
  it("创建时支持文件主名，空白名称回落到默认编号", () => {
    const store = useWorkspaceStore();
    const id = store.createWorkspace("  会议记录  ");
    expect(store.workspaces.find((workspace) => workspace.id === id)?.name).toBe("会议记录");

    store.createWorkspace("   ");
    expect(store.workspaces[1]?.name).toBe("工作区 2");
  });

  it("整体替换工作区时递增编辑器重置代次", () => {
    const store = useWorkspaceStore();
    const before = store.replaceGeneration;
    store.replaceAll([{ id: "w1", name: "导入", left: "内容", right: "" }]);
    expect(store.replaceGeneration).toBe(before + 1);
  });

  it("删除工作区后新建复用最小未占用编号，不产生重名", () => {
    const store = useWorkspaceStore();
    const first = store.createWorkspace();
    store.createWorkspace();
    store.deleteWorkspace(first);

    store.createWorkspace();

    expect(store.workspaces.map((workspace) => workspace.name)).toEqual(["工作区 2", "工作区 1"]);
  });

  it("新建工作区使用 12 位十六进制 ID", () => {
    const store = useWorkspaceStore();
    const ids = Array.from({ length: 12 }, () => store.createWorkspace());

    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{12}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("十六进制 ID 冲突时递增保持唯一", () => {
    const randomSpy = vi.spyOn(crypto, "getRandomValues").mockImplementation((value) => {
      if (value instanceof Uint8Array) value.fill(0);
      return value;
    });
    try {
      const store = useWorkspaceStore();
      const first = store.createWorkspace();
      const second = store.createWorkspace();

      expect(first).toBe("000000000000");
      expect(second).toBe("000000000001");
    } finally {
      randomSpy.mockRestore();
    }
  });
});
