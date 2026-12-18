<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { ChevronLeft, ChevronRight } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import TooltipIconButton from "@/components/ui/tooltip-icon-button.vue";
import {
  buildMonthCells,
  formatDateLabel,
  formatMonthLabel,
  shiftDateKeyByMonth,
  type CalendarCell,
} from "@/lib/schedule";
import type { ScheduleEvent } from "@/types";

const props = defineProps<{
  selectedDate: string;
  events: readonly ScheduleEvent[];
  todayKey: string;
}>();

const emit = defineEmits<{
  "update:selectedDate": [value: string];
}>();

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;
const gridRef = ref<HTMLElement | null>(null);
const cells = computed(() => buildMonthCells(props.selectedDate));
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

function selectDate(dateKey: string) {
  emit("update:selectedDate", dateKey);
}

function onCellKeydown(event: KeyboardEvent, cell: CalendarCell) {
  const currentIndex = cells.value.findIndex((item) => item.dateKey === cell.dateKey);
  if (currentIndex < 0) return;
  let targetIndex = currentIndex;
  switch (event.key) {
    case "ArrowLeft":
      targetIndex -= 1;
      break;
    case "ArrowRight":
      targetIndex += 1;
      break;
    case "ArrowUp":
      targetIndex -= 7;
      break;
    case "ArrowDown":
      targetIndex += 7;
      break;
    case "Home":
      targetIndex -= currentIndex % 7;
      break;
    case "End":
      targetIndex += 6 - (currentIndex % 7);
      break;
    default:
      return;
  }
  const target = cells.value[targetIndex];
  if (!target?.dateKey) return;
  event.preventDefault();
  if (target.dateKey !== props.selectedDate) emit("update:selectedDate", target.dateKey);
  void nextTick(() => {
    gridRef.value?.querySelector<HTMLElement>(`[data-date-key="${target.dateKey}"]`)?.focus();
  });
}

function shiftMonth(delta: number) {
  emit("update:selectedDate", shiftDateKeyByMonth(props.selectedDate, delta));
}

function goToday() {
  emit("update:selectedDate", props.todayKey);
}

function dayAriaLabel(cell: CalendarCell): string {
  const count = eventCount(cell.dateKey);
  return `${formatDateLabel(cell.dateKey)}${count > 0 ? `，${count} 项日程` : "，无日程"}`;
}

function cellClass(cell: CalendarCell): string {
  if (cell.dateKey === props.selectedDate) {
    return "border-primary bg-accent font-semibold text-accent-foreground";
  }
  if (cell.dateKey === props.todayKey) {
    return "border-primary bg-background text-foreground hover:bg-accent/60";
  }
  if (cell.inCurrentMonth) {
    return "border-transparent text-foreground hover:bg-accent/60";
  }
  return "border-transparent text-muted-foreground hover:bg-accent/40";
}
</script>

<template>
  <section class="min-w-0 rounded-lg border border-border bg-card p-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="m-0 text-sm font-semibold">{{ monthLabel }}</h3>
        <Button size="sm" variant="outline" @click="goToday">今天</Button>
      </div>
      <div class="flex items-center gap-1">
        <TooltipIconButton
          title="上个月"
          class="size-7 rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          @click="shiftMonth(-1)"
        >
          <ChevronLeft class="size-4" aria-hidden="true" />
        </TooltipIconButton>
        <TooltipIconButton
          title="下个月"
          class="size-7 rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          @click="shiftMonth(1)"
        >
          <ChevronRight class="size-4" aria-hidden="true" />
        </TooltipIconButton>
      </div>
    </div>

    <div
      class="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground"
      aria-hidden="true"
    >
      <span v-for="weekday in WEEKDAYS" :key="weekday">{{ weekday }}</span>
    </div>
    <div ref="gridRef" class="mt-1 grid grid-cols-7 gap-1" role="group" aria-label="月历">
      <template v-for="(cell, index) in cells" :key="cell.dateKey || `blank-${index}`">
        <button
          v-if="cell.dateKey"
          type="button"
          :data-date-key="cell.dateKey"
          :tabindex="cell.dateKey === selectedDate ? 0 : -1"
          :aria-pressed="cell.dateKey === selectedDate"
          :aria-current="cell.dateKey === todayKey ? 'date' : undefined"
          :aria-label="dayAriaLabel(cell)"
          class="flex min-h-11 min-w-0 flex-col items-center justify-start gap-1 rounded-md border px-0.5 pb-1 pt-1.5 text-xs transition-colors sm:min-h-12"
          :class="cellClass(cell)"
          @click="selectDate(cell.dateKey)"
          @keydown="onCellKeydown($event, cell)"
        >
          <span>{{ cell.day }}</span>
          <span class="flex h-1.5 items-center justify-center gap-0.5" aria-hidden="true">
            <template v-if="eventCount(cell.dateKey) > 0">
              <span
                v-for="index in Math.min(eventCount(cell.dateKey), 3)"
                :key="index"
                class="size-1.5 rounded-full bg-primary"
                :class="index === 3 ? 'hidden shrink-0 sm:block' : 'shrink-0'"
              />
              <span
                v-if="eventCount(cell.dateKey) > 3"
                class="hidden text-[9px] leading-none text-muted-foreground sm:inline"
              >
                +{{ eventCount(cell.dateKey) - 3 }}
              </span>
            </template>
          </span>
        </button>
        <span v-else aria-hidden="true" class="min-h-11 sm:min-h-12" />
      </template>
    </div>
    <p class="m-0 mt-2 text-[11px] text-muted-foreground">
      点选日期查看当天日程；圆点表示已有安排，带底色的日期为当前选中日。
    </p>
  </section>
</template>
