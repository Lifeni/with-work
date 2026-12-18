import { CalendarEvent, Dice, FileText } from "@vicons/tabler";
import type { Component } from "vue";
import type { NavigationGuardReturn, RouteLocationNormalized, RouteRecordRaw } from "vue-router";
import {
  TEXT_APP_DESCRIPTION,
  TEXT_APP_ID,
  TEXT_APP_NAME,
  ensureTextWorkspaceRoute,
  textAppRoute,
} from "@/apps/text/route";
import {
  RANDOM_APP_DESCRIPTION,
  RANDOM_APP_ID,
  RANDOM_APP_NAME,
  randomAppRoute,
} from "@/apps/random/route";
import {
  SCHEDULE_APP_DESCRIPTION,
  SCHEDULE_APP_ID,
  SCHEDULE_APP_NAME,
  scheduleAppRoute,
} from "@/apps/schedule/route";

export interface WorkbenchAppDefinition {
  id: string;
  name: string;
  description: string;
  entryPath: string;
  icon: Component;
  routes: readonly RouteRecordRaw[];
  beforeEach?: (to: RouteLocationNormalized) => NavigationGuardReturn;
}

export const WORKBENCH_APPS: readonly WorkbenchAppDefinition[] = [
  {
    id: TEXT_APP_ID,
    name: TEXT_APP_NAME,
    description: TEXT_APP_DESCRIPTION,
    entryPath: "/editor",
    icon: FileText,
    routes: [textAppRoute],
    beforeEach: ensureTextWorkspaceRoute,
  },
  {
    id: RANDOM_APP_ID,
    name: RANDOM_APP_NAME,
    description: RANDOM_APP_DESCRIPTION,
    entryPath: "/random",
    icon: Dice,
    routes: [randomAppRoute],
  },
  {
    id: SCHEDULE_APP_ID,
    name: SCHEDULE_APP_NAME,
    description: SCHEDULE_APP_DESCRIPTION,
    entryPath: "/schedule",
    icon: CalendarEvent,
    routes: [scheduleAppRoute],
  },
];

export const DEFAULT_APP_PATH = WORKBENCH_APPS[0]?.entryPath ?? "/";
