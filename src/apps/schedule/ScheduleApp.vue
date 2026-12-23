<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { CalendarEvent, ListCheck } from "@vicons/tabler";
import AppDialog from "@/components/ui/dialog.vue";
import MobileWeekStrip from "./components/MobileWeekStrip.vue";
import EventAgenda from "./components/EventAgenda.vue";
import MonthCalendar from "./components/MonthCalendar.vue";
import TaskPanel from "./components/TaskPanel.vue";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { useTodayKey } from "@/hooks/useTodayKey";
import { useScheduleStore } from "@/stores/schedule";

const scheduleStore = useScheduleStore();
const todayKey = useTodayKey();
const isMobileLayout = useMobileLayout();
const selectedDate = ref(todayKey.value);
const mobileView = ref<"agenda" | "tasks">("agenda");
const calendarOpen = ref(false);
watch(isMobileLayout, (mobile) => {
  if (!mobile) calendarOpen.value = false;
});
const todayEventCount = computed(
  () => scheduleStore.events.filter((event) => event.date === todayKey.value).length,
);
const pendingTaskCount = computed(
  () => scheduleStore.tasks.filter((task) => !task.completed).length,
);
</script>

<template>
  <div
    class="flex h-full min-h-0 flex-col"
    :class="isMobileLayout ? 'bg-muted/30' : 'bg-background'"
  >
    <header
      v-if="isMobileLayout"
      class="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-card/95 px-4 backdrop-blur"
    >
      <div class="flex min-w-0 items-center gap-2">
        <span
          class="flex size-7 items-center justify-center rounded-[10px] bg-primary/10 text-primary"
        >
          <CalendarEvent class="size-4" aria-hidden="true" />
        </span>
        <h2 class="m-0 text-base font-semibold">日程</h2>
      </div>
      <p class="m-0 shrink-0 text-[11px] text-muted-foreground">
        今日 {{ todayEventCount }} · 待办 {{ pendingTaskCount }}
      </p>
    </header>
    <div
      class="min-h-0 flex-1 overflow-y-auto"
      :class="isMobileLayout ? 'px-4 py-3 pb-6' : 'p-3 sm:p-4'"
    >
      <div
        class="mx-auto flex w-full max-w-6xl flex-col"
        :class="isMobileLayout ? 'gap-3' : 'gap-4'"
      >
        <div v-if="!isMobileLayout" class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-2">
            <CalendarEvent class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 class="m-0 text-sm font-semibold">日程</h2>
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

        <div
          v-if="isMobileLayout"
          role="group"
          aria-label="日程任务视图"
          class="ww-segmented w-full"
        >
          <button
            type="button"
            :aria-pressed="mobileView === 'agenda'"
            aria-label="日程"
            class="ww-segmented-item h-8 flex-1"
            @click="mobileView = 'agenda'"
          >
            <CalendarEvent class="size-3.5" aria-hidden="true" />
            日程
          </button>
          <button
            type="button"
            :aria-pressed="mobileView === 'tasks'"
            aria-label="任务"
            class="ww-segmented-item h-8 flex-1"
            @click="mobileView = 'tasks'"
          >
            <ListCheck class="size-3.5" aria-hidden="true" />
            任务
          </button>
        </div>

        <template v-if="isMobileLayout">
          <div v-show="mobileView === 'agenda'" class="flex min-w-0 flex-col gap-3">
            <MobileWeekStrip
              v-model:selected-date="selectedDate"
              :today-key="todayKey"
              :events="scheduleStore.events"
              @open-calendar="calendarOpen = true"
            />
            <EventAgenda v-model:date="selectedDate" />
          </div>
          <TaskPanel v-show="mobileView === 'tasks'" :today-key="todayKey" />

          <AppDialog
            :open="calendarOpen"
            title="选择日期"
            content-class="ww-month-calendar-dialog"
            mobile-fullscreen
            @update:open="calendarOpen = $event"
          >
            <MonthCalendar
              v-model:selected-date="selectedDate"
              :events="scheduleStore.events"
              :today-key="todayKey"
              @select-date="calendarOpen = false"
            />
          </AppDialog>
        </template>

        <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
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
