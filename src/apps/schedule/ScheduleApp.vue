<script setup lang="ts">
import { computed, ref } from "vue";
import { CalendarEvent } from "@vicons/tabler";
import EventAgenda from "./components/EventAgenda.vue";
import MonthCalendar from "./components/MonthCalendar.vue";
import TaskPanel from "./components/TaskPanel.vue";
import { useTodayKey } from "@/hooks/useTodayKey";
import { useScheduleStore } from "@/stores/schedule";

const scheduleStore = useScheduleStore();
const todayKey = useTodayKey();
const selectedDate = ref(todayKey.value);
const todayEventCount = computed(
  () => scheduleStore.events.filter((event) => event.date === todayKey.value).length,
);
const pendingTaskCount = computed(
  () => scheduleStore.tasks.filter((task) => !task.completed).length,
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col bg-background">
    <div class="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-2">
            <CalendarEvent class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 class="m-0 text-sm font-semibold">日程任务</h2>
              <p class="m-0 mt-0.5 text-xs text-muted-foreground">
                安排日程与待办任务，所有内容仅保存在当前浏览器。
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span class="rounded-md border border-border bg-card px-2 py-1">
              今日日程 {{ todayEventCount }}
            </span>
            <span class="rounded-md border border-border bg-card px-2 py-1">
              待办任务 {{ pendingTaskCount }}
            </span>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
          <div class="flex min-w-0 flex-col gap-4">
            <MonthCalendar
              v-model:selected-date="selectedDate"
              :events="scheduleStore.events"
              :today-key="todayKey"
            />
            <EventAgenda v-model:date="selectedDate" />
          </div>
          <TaskPanel :today-key="todayKey" />
        </div>
      </div>
    </div>
  </div>
</template>
