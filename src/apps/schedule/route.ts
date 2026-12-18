import type { RouteRecordRaw } from "vue-router";

export const SCHEDULE_APP_ID = "schedule";
export const SCHEDULE_APP_NAME = "日程任务";
export const SCHEDULE_APP_DESCRIPTION = "安排日程与跟踪待办任务";

export const scheduleAppRoute: RouteRecordRaw = {
  path: "/schedule",
  name: "schedule",
  component: () => import("./ScheduleApp.vue"),
  meta: {
    appId: SCHEDULE_APP_ID,
    appName: SCHEDULE_APP_NAME,
    mainLabel: SCHEDULE_APP_NAME,
  },
};
