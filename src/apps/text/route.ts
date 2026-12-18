import type { NavigationGuardReturn, RouteLocationNormalized, RouteRecordRaw } from "vue-router";
import { useWorkspaceStore } from "@/stores/workspace";

export const TEXT_APP_ID = "text";
export const TEXT_APP_NAME = "文字处理";
export const TEXT_APP_DESCRIPTION = "整理、比较和转换文本";
export const TEXT_ROUTE_NAME = "text";

export function ensureTextWorkspaceRoute(to: RouteLocationNormalized): NavigationGuardReturn {
  const workspaceStore = useWorkspaceStore();
  if (workspaceStore.workspaces.length === 0) workspaceStore.createWorkspace();

  const rawWorkspaceId = to.params.workspaceId;
  const requestedId = Array.isArray(rawWorkspaceId) ? rawWorkspaceId[0] : rawWorkspaceId;
  const targetId =
    workspaceStore.workspaces.find((workspace) => workspace.id === requestedId)?.id ??
    workspaceStore.workspaces.find((workspace) => workspace.id === workspaceStore.activeId)?.id ??
    workspaceStore.workspaces[0]?.id;

  if (!targetId) return true;
  if (requestedId !== targetId) {
    return {
      name: TEXT_ROUTE_NAME,
      params: { workspaceId: targetId },
      replace: true,
    };
  }
  return true;
}

export const textAppRoute: RouteRecordRaw = {
  path: "/editor/:workspaceId?",
  name: TEXT_ROUTE_NAME,
  component: () => import("./TextApp.vue"),
  meta: {
    appId: TEXT_APP_ID,
    appName: TEXT_APP_NAME,
    mainLabel: `${TEXT_APP_NAME}工作区`,
  },
};
