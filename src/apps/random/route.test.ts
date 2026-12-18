import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryHistory } from "vue-router";
import { createWorkbenchRouter } from "@/router";
import { RANDOM_TOOLS } from "@/apps/random/tools";
import { resetStores } from "@/test/resetStores";

beforeEach(() => {
  resetStores();
});

describe("随机工具路由", () => {
  it("四个工具名称统一为四个汉字", () => {
    expect(RANDOM_TOOLS.map((tool) => tool.name)).toEqual([
      "随机转盘",
      "随机数字",
      "随机抽签",
      "洗牌分组",
    ]);
    for (const tool of RANDOM_TOOLS) expect(tool.name).toHaveLength(4);
  });

  it("默认进入随机转盘并同步页面标题", async () => {
    const router = createWorkbenchRouter(createMemoryHistory());
    await router.push("/random");
    await router.isReady();

    expect(router.currentRoute.value.fullPath).toBe("/random/wheel");
    expect(router.currentRoute.value.meta.appName).toBe("随机工具");
    expect(router.currentRoute.value.meta.toolName).toBe("随机转盘");
    expect(router.currentRoute.value.meta.mainLabel).toBe("随机工具");
    expect(document.title).toBe("随机工具 · 一点微小的工作");
  }, 15_000);

  it("随机工具下的未知路径回落到随机转盘", async () => {
    const router = createWorkbenchRouter(createMemoryHistory());
    await router.push("/random/not-found");
    await router.isReady();

    expect(router.currentRoute.value.fullPath).toBe("/random/wheel");
  }, 15_000);
});
