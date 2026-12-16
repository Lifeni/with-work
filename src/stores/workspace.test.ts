import { beforeEach, describe, expect, it } from "vitest";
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
});
