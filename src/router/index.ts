import {
  createRouter,
  createWebHistory,
  type RouteRecordRaw,
  type RouterHistory,
} from "vue-router";
import { DEFAULT_APP_PATH, WORKBENCH_APPS } from "@/workbench/apps";

declare module "vue-router" {
  interface RouteMeta {
    appId?: string;
    appName?: string;
    mainLabel?: string;
    toolName?: string;
  }
}

export const workbenchRoutes: RouteRecordRaw[] = [
  ...WORKBENCH_APPS.flatMap((app) => [...app.routes]),
  { path: "/", redirect: DEFAULT_APP_PATH },
  { path: "/:pathMatch(.*)*", redirect: DEFAULT_APP_PATH },
];

export function createWorkbenchRouter(
  history: RouterHistory = createWebHistory(import.meta.env.BASE_URL),
) {
  const router = createRouter({
    history,
    routes: workbenchRoutes,
  });

  router.beforeEach((to) => {
    const app = WORKBENCH_APPS.find((item) => item.id === to.meta.appId);
    return app?.beforeEach?.(to);
  });

  router.afterEach((to) => {
    document.title = to.meta.appName ? `${to.meta.appName} · 一点微小的工作` : "一点微小的工作";
  });

  return router;
}
