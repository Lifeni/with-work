import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryHistory } from "vue-router";
import { createWorkbenchRouter } from "@/router";
import {
  SCHEDULE_APP_DESCRIPTION,
  SCHEDULE_APP_ID,
  SCHEDULE_APP_NAME,
} from "@/apps/schedule/route";
import { resetStores } from "@/test/resetStores";
import { WORKBENCH_APPS } from "@/workbench/apps";

beforeEach(() => {
  resetStores();
});

describe("日程任务路由", () => {
  it("注册为工作台第三个应用并提供 /schedule 入口", () => {
    expect(WORKBENCH_APPS.map((app) => app.id)).toEqual(["text", "random", "schedule"]);
    expect(WORKBENCH_APPS.find((app) => app.id === SCHEDULE_APP_ID)).toMatchObject({
      name: SCHEDULE_APP_NAME,
      description: SCHEDULE_APP_DESCRIPTION,
      entryPath: "/schedule",
    });
  });

  it("进入 /schedule 同步页面标题与主区域名称", async () => {
    const router = createWorkbenchRouter(createMemoryHistory());
    await router.push("/schedule");
    await router.isReady();

    expect(router.currentRoute.value.name).toBe("schedule");
    expect(router.currentRoute.value.meta.appId).toBe("schedule");
    expect(router.currentRoute.value.meta.appName).toBe("日程任务");
    expect(router.currentRoute.value.meta.mainLabel).toBe("日程任务");
    expect(document.title).toBe("日程任务 · 一点微小的工作");
  }, 15_000);
});
