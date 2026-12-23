import type { RouteRecordRaw } from "vue-router";
import type { RandomToolId } from "@/types";
import { RANDOM_TOOLS } from "./tools";

export const RANDOM_APP_ID = "random";
export const RANDOM_APP_NAME = "随机";
export const RANDOM_APP_DESCRIPTION = "转盘、数字与抽签分组";
export const RANDOM_ROUTE_NAME = "random";

const TOOL_VIEW_LOADERS = {
  wheel: () => import("./views/WheelView.vue"),
  numbers: () => import("./views/NumbersView.vue"),
  pick: () => import("./views/PickView.vue"),
  shuffle: () => import("./views/ShuffleView.vue"),
} satisfies Record<RandomToolId, () => Promise<unknown>>;

export const randomAppRoute: RouteRecordRaw = {
  path: "/random",
  name: RANDOM_ROUTE_NAME,
  component: () => import("./RandomApp.vue"),
  redirect: { name: "random-wheel" },
  meta: {
    appId: RANDOM_APP_ID,
    appName: RANDOM_APP_NAME,
    mainLabel: RANDOM_APP_NAME,
  },
  children: [
    ...RANDOM_TOOLS.map((tool) => ({
      path: tool.id,
      name: tool.routeName,
      component: TOOL_VIEW_LOADERS[tool.id],
      meta: { toolName: tool.name },
    })),
    { path: ":pathMatch(.*)*", redirect: "/random/wheel" },
  ],
};
