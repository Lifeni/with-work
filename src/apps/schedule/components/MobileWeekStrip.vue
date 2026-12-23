<script setup lang="ts">
import { computed } from "vue";
import { Calendar, ChevronLeft, ChevronRight } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import TooltipIconButton from "@/components/ui/tooltip-icon-button.vue";
import { formatDateLabel, formatMonthLabel } from "@/lib/schedule";
import type { ScheduleEvent } from "@/types";
import { buildWeekDays, shiftDateKeyByDays } from "../week";

const props = defineProps<{
  selectedDate: string;
  todayKey: string;
  events: readonly ScheduleEvent[];
}>();

const emit = defineEmits<{
  "update:selectedDate": [value: string];
  "open-calendar": [];
}>();

const weekDays = computed(() => buildWeekDays(props.selectedDate, props.todayKey));
const monthLabel = computed(() => formatMonthLabel(props.selectedDate));
const eventCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const event of props.events) {
    counts.set(event.date, (counts.get(event.date) ?? 0) + 1);
  }
  return counts;
});

function eventCount(dateKey: string): number {
  return eventCounts.value.get(dateKey) ?? 0;
}

function shiftWeek(delta: number) {
  emit("update:selectedDate", shiftDateKeyByDays(props.selectedDate, delta * 7));
}

function selectDate(dateKey: string) {
  if (dateKey) emit("update:selectedDate", dateKey);
}

function dayAriaLabel(dateKey: string): string {
  const count = eventCount(dateKey);
  return `${formatDateLabel(dateKey)}${count > 0 ? `，${count} 项日程` : "，无日程"}`;
}

function cellClass(dateKey: string): string {
  if (dateKey === props.selectedDate) {
    return "border-primary bg-primary/10 font-semibold text-primary";
  }
  if (dateKey === props.todayKey) {
    return "border-primary/40 bg-primary/5 text-primary";
  }
  return "border-transparent bg-transparent text-foreground hover:bg-muted/60";
}
</script>

<template>
  <section class="min-w-0 rounded-2xl border border-border/60 bg-card p-3">
    <div class="flex items-center gap-1">
      <TooltipIconButton
        title="上一周"
        class="!size-9 rounded-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="shiftWeek(-1)"
      >
        <ChevronLeft class="size-4" aria-hidden="true" />
      </TooltipIconButton>
      <h3 class="m-0 min-w-0 flex-1 text-center text-sm font-semibold">{{ monthLabel }}</h3>
      <Button
        size="sm"
        variant="outline"
        class="!h-8 shrink-0 px-2.5 text-xs"
        @click="emit('open-calendar')"
      >
        <Calendar class="size-3.5" aria-hidden="true" />
        月历
      </Button>
      <TooltipIconButton
        title="下一周"
        class="!size-9 rounded-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="shiftWeek(1)"
      >
        <ChevronRight class="size-4" aria-hidden="true" />
      </TooltipIconButton>
    </div>

    <div class="no-scrollbar mt-2 overflow-x-auto">
      <div class="grid min-w-[332px] grid-cols-7 gap-1" role="group" aria-label="一周日期">
        <template v-for="(day, index) in weekDays" :key="day.dateKey || `blank-${index}`">
          <button
            v-if="day.dateKey"
            type="button"
            :aria-label="dayAriaLabel(day.dateKey)"
            :aria-pressed="day.dateKey === selectedDate"
            :aria-current="day.isToday ? 'date' : undefined"
            class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1 text-xs transition-colors"
            :class="cellClass(day.dateKey)"
            @click="selectDate(day.dateKey)"
          >
            <span class="text-[10px] leading-none text-muted-foreground">{{ day.weekday }}</span>
            <span class="text-sm font-medium leading-none">{{ day.day }}</span>
            <span class="flex h-1.5 items-center justify-center" aria-hidden="true">
              <span
                v-if="eventCount(day.dateKey) > 0"
                class="block size-1.5 rounded-full bg-primary"
              />
            </span>
          </button>
          <span v-else aria-hidden="true" class="min-h-12" />
        </template>
      </div>
    </div>
  </section>
</template>
