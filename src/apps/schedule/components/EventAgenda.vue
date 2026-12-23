<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import { Dots, Pencil, Plus, Trash, X } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import Textarea from "@/components/ui/textarea.vue";
import ConfirmDialog from "@/components/shared/ConfirmDialog.vue";
import MobileActionSheet, {
  type MobileActionSheetItem,
} from "@/components/shared/MobileActionSheet.vue";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import {
  formatDateLabel,
  formatEventTime,
  isValidDateKey,
  normalizeTime,
  sortEventsByTime,
} from "@/lib/schedule";
import {
  SCHEDULE_EVENT_LIMIT,
  SCHEDULE_NOTE_LIMIT,
  SCHEDULE_TITLE_LIMIT,
} from "@/lib/scheduleState";
import { useScheduleStore } from "@/stores/schedule";
import { useToastStore } from "@/stores/toast";
import type { ScheduleEvent } from "@/types";

const props = defineProps<{ date: string }>();
const emit = defineEmits<{ "update:date": [value: string] }>();

const MOBILE_EVENT_ACTIONS: MobileActionSheetItem[] = [
  { key: "edit", label: "编辑日程", icon: Pencil },
  { key: "delete", label: "删除日程", icon: Trash, danger: true },
];

const sectionRef = ref<HTMLElement | null>(null);
const titleInputRef = ref<InstanceType<typeof Input> | null>(null);
const formErrorId = useId();
const isMobileLayout = useMobileLayout();
const scheduleStore = useScheduleStore();
const toast = useToastStore().push;

const dayEvents = computed(() =>
  sortEventsByTime(scheduleStore.events.filter((event) => event.date === props.date)),
);
const dateLabel = computed(() => formatDateLabel(props.date));

const formOpen = ref(false);
const editingId = ref<string | null>(null);
const title = ref("");
const eventDate = ref(props.date);
const startTime = ref("");
const endTime = ref("");
const note = ref("");
const formError = ref("");
const pendingDelete = ref<ScheduleEvent | null>(null);
const mobileActionOpen = ref(false);
const mobileActionEvent = ref<ScheduleEvent | null>(null);
let lastFormTrigger: HTMLElement | null = null;
let mobileActionTrigger: HTMLElement | null = null;
let pendingMobileAction: {
  key: string;
  event: ScheduleEvent;
  trigger: HTMLElement | null;
} | null = null;
let deleteTrigger: HTMLElement | null = null;

watch(
  () => props.date,
  () => {
    if (formOpen.value) cancelForm(false);
  },
);
watch(
  () => scheduleStore.restoreRevision,
  () => {
    cancelForm(false);
    pendingDelete.value = null;
    deleteTrigger = null;
  },
);
watch([title, eventDate, startTime, endTime, note], () => {
  if (formError.value) formError.value = "";
});

function rememberFormTrigger() {
  lastFormTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

function focusTitleInput(deferred = false) {
  if (deferred) {
    window.setTimeout(() => titleInputRef.value?.focus(), 0);
    return;
  }
  void nextTick(() => titleInputRef.value?.focus());
}

function startCreate() {
  rememberFormTrigger();
  editingId.value = null;
  title.value = "";
  eventDate.value = props.date;
  startTime.value = "";
  endTime.value = "";
  note.value = "";
  formError.value = "";
  formOpen.value = true;
  focusTitleInput();
}

function startEdit(event: ScheduleEvent, triggerOverride?: HTMLElement | null) {
  if (triggerOverride) lastFormTrigger = triggerOverride;
  else rememberFormTrigger();
  editingId.value = event.id;
  title.value = event.title;
  eventDate.value = event.date;
  startTime.value = event.startTime;
  endTime.value = event.endTime;
  note.value = event.note;
  formError.value = "";
  formOpen.value = true;
  focusTitleInput(Boolean(triggerOverride));
}

function openMobileEventActions(event: ScheduleEvent, mouseEvent: MouseEvent) {
  const target = mouseEvent.currentTarget;
  mobileActionTrigger =
    target instanceof HTMLElement ? target : (document.activeElement as HTMLElement | null);
  mobileActionEvent.value = event;
  pendingMobileAction = null;
  mobileActionOpen.value = true;
}

function selectMobileEventAction(key: string) {
  const event = mobileActionEvent.value;
  if (!event) return;
  pendingMobileAction = { key, event, trigger: mobileActionTrigger };
  mobileActionTrigger = null;
  mobileActionOpen.value = false;
}

function handleMobileActionAfterLeave() {
  const pending = pendingMobileAction;
  pendingMobileAction = null;
  mobileActionEvent.value = null;
  if (!pending) {
    if (mobileActionTrigger?.isConnected) mobileActionTrigger.focus();
    mobileActionTrigger = null;
    return;
  }
  if (pending.key === "edit") startEdit(pending.event, pending.trigger);
  else if (pending.key === "delete") requestDelete(pending.event, pending.trigger);
}

function requestDelete(event: ScheduleEvent, trigger?: HTMLElement | null) {
  deleteTrigger =
    trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  pendingDelete.value = event;
}

function requestDeleteFromClick(event: ScheduleEvent, mouseEvent: MouseEvent) {
  const target = mouseEvent.currentTarget;
  requestDelete(event, target instanceof HTMLElement ? target : null);
}

function cancelDelete() {
  pendingDelete.value = null;
}

function restoreDeleteFocus() {
  const trigger = deleteTrigger;
  deleteTrigger = null;
  if (trigger?.isConnected) trigger.focus();
}

function cancelForm(restoreFocus = true) {
  const trigger = lastFormTrigger;
  formOpen.value = false;
  editingId.value = null;
  formError.value = "";
  lastFormTrigger = null;
  if (restoreFocus && trigger) {
    void nextTick(() => {
      if (trigger.isConnected) trigger.focus();
      else focusAvailableControl();
    });
  }
}

function saveEvent() {
  formError.value = "";
  const cleanTitle = title.value.trim();
  if (!cleanTitle) {
    formError.value = "请输入日程标题。";
    return;
  }
  if (cleanTitle.length > SCHEDULE_TITLE_LIMIT) {
    formError.value = `日程标题最多 ${SCHEDULE_TITLE_LIMIT} 个字。`;
    return;
  }
  if (!isValidDateKey(eventDate.value)) {
    formError.value = "请选择有效日期。";
    return;
  }
  if (note.value.trim().length > SCHEDULE_NOTE_LIMIT) {
    formError.value = `日程备注最多 ${SCHEDULE_NOTE_LIMIT} 个字。`;
    return;
  }
  const start = normalizeTime(startTime.value);
  const end = normalizeTime(endTime.value);
  if (startTime.value.trim() && !start) {
    formError.value = "开始时间格式应为 HH:mm。";
    return;
  }
  if (endTime.value.trim() && !end) {
    formError.value = "结束时间格式应为 HH:mm。";
    return;
  }
  if (!start && end) {
    formError.value = "请先填写开始时间，再填写结束时间。";
    return;
  }
  if (start && end && end <= start) {
    formError.value = "结束时间需晚于开始时间。";
    return;
  }
  const input = {
    title: cleanTitle,
    date: eventDate.value,
    startTime: start,
    endTime: end,
    note: note.value.trim(),
  };
  const wasEditing = editingId.value !== null;
  if (wasEditing) {
    scheduleStore.updateEvent(editingId.value!, input);
  } else if (!scheduleStore.addEvent(input)) {
    formError.value = `最多保存 ${SCHEDULE_EVENT_LIMIT} 条日程。`;
    return;
  }
  const savedDate = input.date;
  cancelForm();
  emit("update:date", savedDate);
  toast(wasEditing ? "已更新日程" : "已添加日程");
}

function focusAvailableControl() {
  if (formOpen.value) {
    titleInputRef.value?.focus();
    return;
  }
  const root = sectionRef.value;
  const nextEdit = root?.querySelector<HTMLElement>(
    'button[aria-label^="编辑日程："], button[aria-label^="日程操作："]',
  );
  if (nextEdit) {
    nextEdit.focus();
    return;
  }
  const createButton = Array.from(root?.querySelectorAll<HTMLElement>("button") ?? []).find(
    (button) => button.textContent?.includes("新建日程"),
  );
  createButton?.focus();
}

function focusAfterDelete() {
  void nextTick(focusAvailableControl);
}

function confirmDelete() {
  const target = pendingDelete.value;
  if (!target) return;
  if (editingId.value === target.id) cancelForm(false);
  scheduleStore.removeEvent(target.id);
  deleteTrigger = null;
  pendingDelete.value = null;
  toast("已删除日程");
  focusAfterDelete();
}
</script>

<template>
  <section
    ref="sectionRef"
    :class="
      isMobileLayout
        ? 'min-w-0 rounded-2xl border border-border/60 bg-card p-3.5'
        : 'min-w-0 rounded-lg border border-border bg-card p-4'
    "
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <h3 class="m-0 font-semibold" :class="isMobileLayout ? 'text-[15px]' : 'text-sm'">
          {{ dateLabel }}
        </h3>
        <p class="m-0 mt-0.5 text-[11px] text-muted-foreground">
          {{ dayEvents.length ? `共 ${dayEvents.length} 项日程` : "当天暂时没有安排" }}
        </p>
      </div>
      <Button
        size="sm"
        :class="isMobileLayout ? '!h-9 px-3 text-xs' : undefined"
        @click="startCreate"
      >
        <Plus class="size-3.5" aria-hidden="true" />
        新建日程
      </Button>
    </div>

    <form
      v-if="formOpen"
      :class="
        isMobileLayout
          ? 'mt-3 flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/30 p-3'
          : 'mt-3 flex flex-col gap-3 rounded-lg border border-border bg-background p-3'
      "
      :aria-describedby="formError ? formErrorId : undefined"
      @submit.prevent="saveEvent"
    >
      <div class="flex items-center justify-between gap-2">
        <h4 class="m-0 text-xs font-medium">{{ editingId ? "编辑日程" : "新建日程" }}</h4>
        <Button
          size="icon-sm"
          variant="ghost"
          title="关闭日程表单"
          :class="isMobileLayout ? '!size-8' : undefined"
          @click="cancelForm()"
        >
          <X class="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        标题
        <Input
          ref="titleInputRef"
          v-model="title"
          class="ww-control-text"
          aria-label="日程标题"
          :aria-invalid="formError ? 'true' : undefined"
          :aria-describedby="formError ? formErrorId : undefined"
          placeholder="例如：项目周会"
        />
      </label>
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        日期
        <Input
          v-model="eventDate"
          type="date"
          class="ww-control-text"
          aria-label="日程日期"
          :aria-invalid="formError ? 'true' : undefined"
          :aria-describedby="formError ? formErrorId : undefined"
        />
      </label>
      <div class="grid grid-cols-2 gap-2">
        <label class="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          开始时间
          <Input
            v-model="startTime"
            type="time"
            class="ww-control-text"
            aria-label="开始时间"
            :aria-invalid="formError ? 'true' : undefined"
            :aria-describedby="formError ? formErrorId : undefined"
          />
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          结束时间
          <Input
            v-model="endTime"
            type="time"
            class="ww-control-text"
            aria-label="结束时间"
            :aria-invalid="formError ? 'true' : undefined"
            :aria-describedby="formError ? formErrorId : undefined"
          />
        </label>
      </div>
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        备注
        <Textarea
          v-model="note"
          :rows="2"
          class="ww-control-text"
          aria-label="日程备注"
          :aria-invalid="formError ? 'true' : undefined"
          :aria-describedby="formError ? formErrorId : undefined"
          placeholder="地点、准备事项…"
        />
      </label>
      <p v-if="formError" :id="formErrorId" role="alert" class="m-0 text-xs text-destructive">
        {{ formError }}
      </p>
      <div class="flex justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          :class="isMobileLayout ? '!h-9 px-3 text-xs' : undefined"
          @click="cancelForm()"
        >
          取消
        </Button>
        <Button size="sm" type="submit" :class="isMobileLayout ? '!h-9 px-3 text-xs' : undefined">
          {{ editingId ? "保存修改" : "添加日程" }}
        </Button>
      </div>
    </form>

    <ul
      v-if="dayEvents.length"
      class="mt-3 flex list-none flex-col gap-2 p-0"
      aria-label="当日日程"
    >
      <li
        v-for="event in dayEvents"
        :key="event.id"
        :class="
          isMobileLayout
            ? 'flex min-w-0 items-start gap-2 rounded-xl border border-border/60 bg-muted/30 p-3'
            : 'flex min-w-0 items-start gap-2 rounded-md border border-border bg-background p-2.5'
        "
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[11px] text-accent-foreground"
            >
              {{ formatEventTime(event) }}
            </span>
            <span
              class="min-w-0 break-words font-medium"
              :class="isMobileLayout ? 'text-sm' : 'text-xs'"
            >
              {{ event.title }}
            </span>
          </div>
          <p
            v-if="event.note"
            class="m-0 mt-1 whitespace-pre-wrap break-words leading-relaxed text-muted-foreground"
            :class="isMobileLayout ? 'text-xs' : 'text-[11px]'"
          >
            {{ event.note }}
          </p>
        </div>
        <div v-if="isMobileLayout" class="flex shrink-0 items-center">
          <Button
            size="icon-sm"
            variant="ghost"
            :title="`日程操作：${event.title}`"
            class="!size-10"
            @click="openMobileEventActions(event, $event)"
          >
            <Dots class="size-[18px]" aria-hidden="true" />
          </Button>
        </div>
        <div v-else class="flex shrink-0 items-center gap-0.5">
          <Button
            size="icon-sm"
            variant="ghost"
            :title="`编辑日程：${event.title}`"
            @click="startEdit(event)"
          >
            <Pencil class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            tone="destructive"
            :title="`删除日程：${event.title}`"
            @click="requestDeleteFromClick(event, $event)"
          >
            <Trash class="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </li>
    </ul>
    <p
      v-else-if="!formOpen"
      class="m-0 mt-3 rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground"
    >
      这一天还没有日程，点击「新建日程」开始安排。
    </p>

    <MobileActionSheet
      v-if="isMobileLayout"
      :open="mobileActionOpen"
      title="日程操作"
      :description="mobileActionEvent?.title"
      :actions="MOBILE_EVENT_ACTIONS"
      @update:open="mobileActionOpen = $event"
      @select="selectMobileEventAction"
      @after-leave="handleMobileActionAfterLeave"
    />

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="删除日程"
      :description="
        pendingDelete ? `将删除日程「${pendingDelete.title}」，此操作不可恢复。` : undefined
      "
      confirm-text="删除"
      destructive
      @confirm="confirmDelete"
      @cancel="cancelDelete"
      @after-leave="restoreDeleteFocus"
    />
  </section>
</template>
