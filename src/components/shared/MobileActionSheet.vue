<script setup lang="ts">
import type { Component } from "vue";
import AppDialog from "@/components/ui/dialog.vue";

export type MobileActionSheetItem = {
  key: string;
  label: string;
  icon?: Component;
  danger?: boolean;
  disabled?: boolean;
};

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    actions: MobileActionSheetItem[];
  }>(),
  { description: undefined },
);

const emit = defineEmits<{
  "update:open": [value: boolean];
  select: [key: string];
  "after-leave": [];
}>();

function choose(key: string) {
  emit("select", key);
  emit("update:open", false);
}

function onMenuKeydown(event: KeyboardEvent) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const items = Array.from(
    (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([disabled])',
    ),
  );
  if (items.length === 0) return;
  event.preventDefault();
  const target =
    event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>('[role="menuitem"]')
      : null;
  const index = target
    ? items.indexOf(target)
    : items.indexOf(document.activeElement as HTMLElement);
  let next = 0;
  if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
  else if (event.key === "ArrowUp") next = index <= 0 ? items.length - 1 : index - 1;
  else if (event.key === "End") next = items.length - 1;
  items[next]?.focus();
}
</script>

<template>
  <AppDialog
    :open="props.open"
    :title="props.title"
    :description="props.description"
    mobile-sheet
    @update:open="(value: boolean) => emit('update:open', value)"
    @after-leave="emit('after-leave')"
  >
    <div role="menu" :aria-label="props.title" class="ww-sheet-group" @keydown="onMenuKeydown">
      <button
        v-for="action in props.actions"
        :key="action.key"
        type="button"
        role="menuitem"
        class="ww-sheet-row"
        :class="action.danger && 'ww-sheet-row--danger'"
        :disabled="action.disabled"
        @click="choose(action.key)"
      >
        <component
          :is="action.icon"
          v-if="action.icon"
          class="size-[18px] shrink-0"
          :class="action.danger ? '' : 'text-muted-foreground'"
          aria-hidden="true"
        />
        {{ action.label }}
      </button>
    </div>
  </AppDialog>
</template>
