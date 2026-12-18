import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryHistory } from "vue-router";
import { createWorkbenchRouter } from "@/router";
import { useWorkspaceStore } from "@/stores/workspace";
import { resetStores } from "@/test/resetStores";

beforeEach(() => {
  resetStores();
});

describe("文字处理工作区路由", () => {
  it("没有工作区时创建首个工作区并重定向到带 ID 的 URL", async () => {
    const router = createWorkbenchRouter(createMemoryHistory());
    await router.push("/");
    await router.isReady();

    const workspaceStore = useWorkspaceStore();
    expect(workspaceStore.workspaces).toHaveLength(1);
    expect(workspaceStore.activeId).toBe(workspaceStore.workspaces[0].id);
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${workspaceStore.activeId}`);
  }, 15_000);

  it("访问 /editor 时重定向到当前工作区的规范 URL", async () => {
    const workspaceStore = useWorkspaceStore();
    const firstId = workspaceStore.createWorkspace();
    workspaceStore.createWorkspace();
    workspaceStore.setActive(firstId);
    const router = createWorkbenchRouter(createMemoryHistory());

    await router.push("/editor");
    await router.isReady();

    expect(router.currentRoute.value.fullPath).toBe(`/editor/${firstId}`);
  }, 15_000);

  it("无效的工作区 ID 回落到当前工作区", async () => {
    const workspaceStore = useWorkspaceStore();
    const activeId = workspaceStore.createWorkspace();
    const router = createWorkbenchRouter(createMemoryHistory());

    await router.push("/editor/ws-not-found");
    await router.isReady();

    expect(router.currentRoute.value.fullPath).toBe(`/editor/${activeId}`);
  }, 15_000);

  it("同一应用路由内参数更新时仍规范化缺失或失效的工作区 ID", async () => {
    const workspaceStore = useWorkspaceStore();
    const deletedId = workspaceStore.createWorkspace("已删除");
    const activeId = workspaceStore.createWorkspace("当前");
    workspaceStore.deleteWorkspace(deletedId);
    const router = createWorkbenchRouter(createMemoryHistory());

    await router.push(`/editor/${activeId}`);
    await router.isReady();

    await router.push("/editor");
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${activeId}`);

    await router.replace(`/editor/${deletedId}`);
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${activeId}`);
  }, 15_000);

  it("未知路径回到工作台默认应用", async () => {
    const router = createWorkbenchRouter(createMemoryHistory());
    await router.push("/unknown/path");
    await router.isReady();

    const workspaceStore = useWorkspaceStore();
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${workspaceStore.activeId}`);
  }, 15_000);
});
