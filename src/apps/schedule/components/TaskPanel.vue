<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import { Check, Dots, Pencil, Plus, Trash, X } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import Toggle from "@/components/ui/toggle.vue";
import ConfirmDialog from "@/components/shared/ConfirmDialog.vue";
import MobileActionSheet, {
  type MobileActionSheetItem,
} from "@/components/shared/MobileActionSheet.vue";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import {
  SCHEDULE_PRIORITIES,
  SCHEDULE_PRIORITY_LABELS,
  formatCompactDate,
  isTaskOverdue,
  isValidDateKey,
  sortTasks,
} from "@/lib/schedule";
import { SCHEDULE_TASK_LIMIT, SCHEDULE_TITLE_LIMIT } from "@/lib/scheduleState";
import { cn } from "@/lib/utils";
import { useScheduleStore } from "@/stores/schedule";
import { useToastStore } from "@/stores/toast";
import type { SchedulePriority, ScheduleTask } from "@/types";

type TaskFilter = "all" | "active" | "done";

const PRIORITY_OPTIONS = SCHEDULE_PRIORITIES.map((value) => ({
  value,
  label: SCHEDULE_PRIORITY_LABELS[value],
}));

const PRIORITY_CLASS: Record<SchedulePriority, string> = {
  high: "border border-destructive/30 text-destructive",
  medium: "bg-accent text-accent-foreground",
  low: "bg-muted text-secondary-foreground/75",
};

const MOBILE_TASK_ACTIONS: MobileActionSheetItem[] = [
  { key: "edit", label: "编辑任务", icon: Pencil },
  { key: "delete", label: "删除任务", icon: Trash, danger: true },
];

const props = defineProps<{ todayKey: string }>();
const sectionRef = ref<HTMLElement | null>(null);
const filterGroupRef = ref<HTMLElement | null>(null);
const newTitleInputRef = ref<InstanceType<typeof Input> | null>(null);
const editTitleInputRef = ref<InstanceType<typeof Input> | null>(null);
const addErrorId = useId();
const editErrorId = useId();
const isMobileLayout = useMobileLayout();
const scheduleStore = useScheduleStore();
const toast = useToastStore().push;

const filter = ref<TaskFilter>("all");
const newTitle = ref("");
const newDueDate = ref("");
const newPriority = ref<SchedulePriority>("medium");
const addError = ref("");

const editingId = ref<string | null>(null);
const editTitle = ref("");
const editDueDate = ref("");
const editPriority = ref<SchedulePriority>("medium");
const editError = ref("");
const pendingDelete = ref<ScheduleTask | null>(null);
const mobileActionOpen = ref(false);
const mobileActionTask = ref<ScheduleTask | null>(null);
let editTrigger: HTMLElement | null = null;
let mobileActionTrigger: HTMLElement | null = null;
let pendingMobileAction: {
  key: string;
  task: ScheduleTask;
  trigger: HTMLElement | null;
} | null = null;
let deleteTrigger: HTMLElement | null = null;

const counts = computed(() => {
  const done = scheduleStore.tasks.filter((task) => task.completed).length;
  return { all: scheduleStore.tasks.length, active: scheduleStore.tasks.length - done, done };
});
const overdueCount = computed(
  () => scheduleStore.tasks.filter((task) => isTaskOverdue(task, props.todayKey)).length,
);
const visibleTasks = computed(() => {
  const filtered = scheduleStore.tasks.filter((task) => {
    if (filter.value === "active") return !task.completed;
    if (filter.value === "done") return task.completed;
    return true;
  });
  return sortTasks(filtered);
});
const emptyLabel = computed(() => {
  if (scheduleStore.tasks.length === 0) return "还没有任务，先添加一条待办吧。";
  if (filter.value === "active") return "没有待办任务。";
  if (filter.value === "done") return "还没有已完成的任务。";
  return "没有符合条件的任务。";
});

watch(
  () => scheduleStore.restoreRevision,
  () => {
    cancelEdit(false);
    pendingDelete.value = null;
    deleteTrigger = null;
    addError.value = "";
    editError.value = "";
  },
);
watch([newTitle, newDueDate, newPriority], () => {
  if (addError.value) addError.value = "";
});
watch([editTitle, editDueDate, editPriority], () => {
  if (editError.value) editError.value = "";
});

function addTask() {
  addError.value = "";
  const title = newTitle.value.trim();
  if (!title) {
    addError.value = "请输入任务标题。";
    return;
  }
  if (title.length > SCHEDULE_TITLE_LIMIT) {
    addError.value = `任务标题最多 ${SCHEDULE_TITLE_LIMIT} 个字。`;
    return;
  }
  if (newDueDate.value && !isValidDateKey(newDueDate.value)) {
    addError.value = "请选择有效截止日期，或留空表示不设截止日期。";
    return;
  }
  const task = scheduleStore.addTask({
    title,
    dueDate: newDueDate.value,
    priority: newPriority.value,
  });
  if (!task) {
    addError.value = `最多保存 ${SCHEDULE_TASK_LIMIT} 个任务。`;
    return;
  }
  newTitle.value = "";
  newDueDate.value = "";
  newPriority.value = "medium";
  if (filter.value === "done") filter.value = "all";
  toast("已添加任务");
  void nextTick(() => newTitleInputRef.value?.focus());
}

function startEdit(task: ScheduleTask, triggerOverride?: HTMLElement | null) {
  editTrigger =
    triggerOverride ??
    (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  editingId.value = task.id;
  editTitle.value = task.title;
  editDueDate.value = task.dueDate;
  editPriority.value = task.priority;
  editError.value = "";
  if (triggerOverride) {
    window.setTimeout(() => editTitleInputRef.value?.focus(), 0);
  } else {
    void nextTick(() => editTitleInputRef.value?.focus());
  }
}

function openMobileTaskActions(task: ScheduleTask, mouseEvent: MouseEvent) {
  const target = mouseEvent.currentTarget;
  mobileActionTrigger =
    target instanceof HTMLElement ? target : (document.activeElement as HTMLElement | null);
  mobileActionTask.value = task;
  pendingMobileAction = null;
  mobileActionOpen.value = true;
}

function selectMobileTaskAction(key: string) {
  const task = mobileActionTask.value;
  if (!task) return;
  pendingMobileAction = { key, task, trigger: mobileActionTrigger };
  mobileActionTrigger = null;
  mobileActionOpen.value = false;
}

function handleMobileActionAfterLeave() {
  const pending = pendingMobileAction;
  pendingMobileAction = null;
  mobileActionTask.value = null;
  if (!pending) {
    if (mobileActionTrigger?.isConnected) mobileActionTrigger.focus();
    mobileActionTrigger = null;
    return;
  }
  if (pending.key === "edit") startEdit(pending.task, pending.trigger);
  else if (pending.key === "delete") requestDelete(pending.task, pending.trigger);
}

function requestDelete(task: ScheduleTask, trigger?: HTMLElement | null) {
  deleteTrigger =
    trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  pendingDelete.value = task;
}

function requestDeleteFromClick(task: ScheduleTask, mouseEvent: MouseEvent) {
  const target = mouseEvent.currentTarget;
  requestDelete(task, target instanceof HTMLElement ? target : null);
}

function cancelDelete() {
  pendingDelete.value = null;
}

function restoreDeleteFocus() {
  const trigger = deleteTrigger;
  deleteTrigger = null;
  if (trigger?.isConnected) trigger.focus();
}

function cancelEdit(restoreFocus = true) {
  const trigger = editTrigger;
  editingId.value = null;
  editError.value = "";
  editTrigger = null;
  if (restoreFocus) {
    void nextTick(() => {
      if (trigger?.isConnected) trigger.focus();
      else focusAvailableTaskControl();
    });
  }
}

function saveEdit() {
  editError.value = "";
  const title = editTitle.value.trim();
  if (!title) {
    editError.value = "请输入任务标题。";
    return;
  }
  if (title.length > SCHEDULE_TITLE_LIMIT) {
    editError.value = `任务标题最多 ${SCHEDULE_TITLE_LIMIT} 个字。`;
    return;
  }
  if (editDueDate.value && !isValidDateKey(editDueDate.value)) {
    editError.value = "请选择有效截止日期，或留空表示不设截止日期。";
    return;
  }
  if (!editingId.value) return;
  scheduleStore.updateTask(editingId.value, {
    title,
    dueDate: editDueDate.value,
    priority: editPriority.value,
  });
  cancelEdit();
  toast("已更新任务");
}

function toggleTask(task: ScheduleTask) {
  const leavesView =
    (filter.value === "active" && !task.completed) || (filter.value === "done" && task.completed);
  scheduleStore.toggleTask(task.id);
  if (!leavesView) return;
  void nextTick(() => {
    const activeFilter = filterGroupRef.value?.querySelector<HTMLElement>(
      'button[aria-pressed="true"]',
    );
    if (activeFilter) {
      activeFilter.focus();
      return;
    }
    newTitleInputRef.value?.focus();
  });
}

function focusAvailableTaskControl() {
  if (editingId.value !== null) {
    editTitleInputRef.value?.focus();
    return;
  }
  const root = sectionRef.value;
  const nextTarget =
    root?.querySelector<HTMLElement>(
      'button[aria-label^="编辑任务："], button[aria-label^="任务操作："]',
    ) ?? root?.querySelector<HTMLElement>('[role="checkbox"]');
  if (nextTarget) {
    nextTarget.focus();
    return;
  }
  newTitleInputRef.value?.focus();
}

function focusAfterDelete() {
  void nextTick(focusAvailableTaskControl);
}

function confirmDelete() {
  const target = pendingDelete.value;
  if (!target) return;
  if (editingId.value === target.id) cancelEdit(false);
  scheduleStore.removeTask(target.id);
  deleteTrigger = null;
  pendingDelete.value = null;
  toast("已删除任务");
  focusAfterDelete();
}

function dueLabel(task: ScheduleTask): string {
  if (!task.dueDate) return "";
  if (!task.completed && task.dueDate < props.todayKey) {
    return `已逾期 · ${formatCompactDate(task.dueDate, props.todayKey)}`;
  }
  if (task.dueDate === props.todayKey) return "今天到期";
  return `${formatCompactDate(task.dueDate, props.todayKey)} 到期`;
}

function dueClass(task: ScheduleTask): string {
  if (task.completed) return "bg-muted text-secondary-foreground/75";
  if (task.dueDate < props.todayKey) return "border border-destructive/30 text-destructive";
  if (task.dueDate === props.todayKey) return "bg-accent text-accent-foreground";
  return "bg-muted text-secondary-foreground/75";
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
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 class="m-0 text-sm font-semibold">任务清单</h3>
        <p class="m-0 mt-0.5 text-[11px] text-muted-foreground">
          待办 {{ counts.active }} · 已完成 {{ counts.done }}
          <span v-if="overdueCount > 0" class="text-destructive">· 已逾期 {{ overdueCount }}</span>
        </p>
      </div>
    </div>

    <form
      v-if="editingId === null"
      class="mt-3 flex flex-col gap-2"
      :aria-describedby="addError ? addErrorId : undefined"
      @submit.prevent="addTask"
    >
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        任务标题
        <Input
          ref="newTitleInputRef"
          v-model="newTitle"
          class="ww-control-text"
          aria-label="新任务标题"
          :aria-invalid="addError ? 'true' : undefined"
          :aria-describedby="addError ? addErrorId : undefined"
          placeholder="添加任务，例如：整理周报…"
        />
      </label>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
        <label class="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          截止日期
          <Input
            v-model="newDueDate"
            type="date"
            class="ww-control-text w-full"
            aria-label="新任务截止日期"
            :aria-invalid="addError ? 'true' : undefined"
            :aria-describedby="addError ? addErrorId : undefined"
          />
        </label>
        <div class="flex flex-col gap-1 text-xs text-muted-foreground">
          <span>优先级</span>
          <div role="group" aria-label="新任务优先级" class="flex gap-1">
            <Toggle
              v-for="option in PRIORITY_OPTIONS"
              :key="option.value"
              :active="newPriority === option.value"
              @click="newPriority = option.value"
            >
              {{ option.label }}
            </Toggle>
          </div>
        </div>
        <Button
          size="sm"
          type="submit"
          :class="
            cn('justify-self-end sm:justify-self-auto', isMobileLayout && '!h-9 px-3 text-xs')
          "
          :disabled="!newTitle.trim()"
        >
          <Plus class="size-3.5" aria-hidden="true" />
          添加
        </Button>
      </div>
      <p v-if="addError" :id="addErrorId" role="alert" class="m-0 text-xs text-destructive">
        {{ addError }}
      </p>
    </form>

    <form
      v-else
      :class="
        isMobileLayout
          ? 'mt-3 flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/30 p-3'
          : 'mt-3 flex flex-col gap-2 rounded-lg border border-border bg-background p-3'
      "
      :aria-describedby="editError ? editErrorId : undefined"
      @submit.prevent="saveEdit"
    >
      <div class="flex items-center justify-between gap-2">
        <h4 class="m-0 text-xs font-medium">编辑任务</h4>
        <Button
          size="icon-sm"
          variant="ghost"
          title="取消编辑"
          :class="isMobileLayout ? '!size-8' : undefined"
          @click="cancelEdit()"
        >
          <X class="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        任务标题
        <Input
          ref="editTitleInputRef"
          v-model="editTitle"
          class="ww-control-text"
          aria-label="编辑任务标题"
          :aria-invalid="editError ? 'true' : undefined"
          :aria-describedby="editError ? editErrorId : undefined"
        />
      </label>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label class="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          截止日期
          <Input
            v-model="editDueDate"
            type="date"
            class="ww-control-text w-full"
            aria-label="编辑任务截止日期"
            :aria-invalid="editError ? 'true' : undefined"
            :aria-describedby="editError ? editErrorId : undefined"
          />
        </label>
        <div class="flex flex-col gap-1 text-xs text-muted-foreground">
          <span>优先级</span>
          <div role="group" aria-label="编辑任务优先级" class="flex gap-1">
            <Toggle
              v-for="option in PRIORITY_OPTIONS"
              :key="option.value"
              :active="editPriority === option.value"
              @click="editPriority = option.value"
            >
              {{ option.label }}
            </Toggle>
          </div>
        </div>
      </div>
      <p v-if="editError" :id="editErrorId" role="alert" class="m-0 text-xs text-destructive">
        {{ editError }}
      </p>
      <div class="flex justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          :class="isMobileLayout ? '!h-9 px-3 text-xs' : undefined"
          @click="cancelEdit()"
        >
          取消
        </Button>
        <Button size="sm" type="submit" :class="isMobileLayout ? '!h-9 px-3 text-xs' : undefined">
          保存修改
        </Button>
      </div>
    </form>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <div
        ref="filterGroupRef"
        role="group"
        aria-label="任务筛选"
        :class="
          isMobileLayout
            ? 'no-scrollbar flex max-w-full flex-nowrap gap-1 overflow-x-auto'
            : 'flex flex-wrap gap-1'
        "
      >
        <Toggle
          :active="filter === 'all'"
          :class="isMobileLayout ? 'shrink-0' : undefined"
          @click="filter = 'all'"
        >
          全部
        </Toggle>
        <Toggle
          :active="filter === 'active'"
          :class="isMobileLayout ? 'shrink-0' : undefined"
          @click="filter = 'active'"
        >
          待办
        </Toggle>
        <Toggle
          :active="filter === 'done'"
          :class="isMobileLayout ? 'shrink-0' : undefined"
          @click="filter = 'done'"
        >
          已完成
        </Toggle>
      </div>
    </div>

    <ul
      v-if="visibleTasks.length"
      class="mt-3 flex list-none flex-col gap-2 p-0"
      aria-label="任务列表"
    >
      <li
        v-for="task in visibleTasks"
        :key="task.id"
        :class="
          isMobileLayout
            ? 'flex min-w-0 items-start gap-2 rounded-xl border border-border/60 bg-muted/30 p-3'
            : 'flex min-w-0 items-start gap-2.5 rounded-md border border-border bg-background p-2.5'
        "
      >
        <button
          type="button"
          role="checkbox"
          :aria-checked="task.completed"
          :aria-label="
            task.completed ? `标记为未完成：${task.title}` : `标记为已完成：${task.title}`
          "
          class="flex shrink-0 items-center justify-center"
          :class="isMobileLayout ? '!size-10 -ml-1 -mt-1' : 'mt-0.5 size-5'"
          @click="toggleTask(task)"
        >
          <span
            class="flex items-center justify-center rounded-md border transition-colors"
            :class="[
              isMobileLayout ? 'size-6' : 'size-5',
              task.completed
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-muted-foreground text-primary hover:border-primary hover:bg-accent',
            ]"
          >
            <Check
              v-if="task.completed"
              :class="isMobileLayout ? 'size-4' : 'size-3.5'"
              aria-hidden="true"
            />
          </span>
        </button>
        <div class="min-w-0 flex-1">
          <p
            class="m-0 break-words font-medium leading-relaxed"
            :class="[
              isMobileLayout ? 'text-sm' : 'text-xs',
              task.completed ? 'text-muted-foreground line-through' : 'text-foreground',
            ]"
          >
            {{ task.title }}
          </p>
          <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span v-if="task.dueDate" class="rounded px-1.5 py-0.5" :class="dueClass(task)">
              {{ dueLabel(task) }}
            </span>
            <span class="rounded px-1.5 py-0.5" :class="PRIORITY_CLASS[task.priority]">
              {{ SCHEDULE_PRIORITY_LABELS[task.priority] }}优先级
            </span>
          </div>
        </div>
        <div v-if="isMobileLayout" class="flex shrink-0 items-center">
          <Button
            size="icon-sm"
            variant="ghost"
            :title="`任务操作：${task.title}`"
            class="!size-10"
            @click="openMobileTaskActions(task, $event)"
          >
            <Dots class="size-[18px]" aria-hidden="true" />
          </Button>
        </div>
        <div v-else class="flex shrink-0 items-center gap-0.5">
          <Button
            size="icon-sm"
            variant="ghost"
            :title="`编辑任务：${task.title}`"
            @click="startEdit(task)"
          >
            <Pencil class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            tone="destructive"
            :title="`删除任务：${task.title}`"
            @click="requestDeleteFromClick(task, $event)"
          >
            <Trash class="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </li>
    </ul>
    <p
      v-else
      class="m-0 mt-3 rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground"
    >
      {{ emptyLabel }}
    </p>

    <MobileActionSheet
      v-if="isMobileLayout"
      :open="mobileActionOpen"
      title="任务操作"
      :description="mobileActionTask?.title"
      :actions="MOBILE_TASK_ACTIONS"
      @update:open="mobileActionOpen = $event"
      @select="selectMobileTaskAction"
      @after-leave="handleMobileActionAfterLeave"
    />

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="删除任务"
      :description="
        pendingDelete ? `将删除任务「${pendingDelete.title}」，此操作不可恢复。` : undefined
      "
      confirm-text="删除"
      destructive
      @confirm="confirmDelete"
      @cancel="cancelDelete"
      @after-leave="restoreDeleteFocus"
    />
  </section>
</template>
