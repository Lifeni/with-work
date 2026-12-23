<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { NModal } from "naive-ui";
import { X } from "@vicons/tabler";
import { cn } from "@/lib/utils";

/**
 * AppDialog：Naive n-modal 承载的自绘对话框。
 * 卡片结构与原实现一致（Tailwind 语义色 + ww-dialog-content 动画），
 * n-modal 提供遮罩 / ESC / 焦点管理 / Teleport。
 */
const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    description?: string;
    contentClass?: string;
    mobileFullscreen?: boolean;
    mobileSheet?: boolean;
  }>(),
  {
    title: undefined,
    description: undefined,
    contentClass: undefined,
    mobileFullscreen: false,
    mobileSheet: false,
  },
);

const emit = defineEmits<{ "update:open": [value: boolean]; "after-leave": [] }>();
const descriptionId = useId();
const dialogRef = ref<HTMLElement | null>(null);
const sheetHeight = ref<number | null>(null);
let sheetDrag: {
  pointerId: number;
  startY: number;
  startHeight: number;
  minHeight: number;
  maxHeight: number;
} | null = null;

const sheetStyle = computed(() =>
  sheetHeight.value === null
    ? undefined
    : {
        height: `${sheetHeight.value}px`,
        maxHeight: `${sheetHeight.value}px`,
      },
);

watch(
  () => props.open,
  () => {
    sheetHeight.value = null;
    sheetDrag = null;
  },
);

function sheetBounds(currentHeight: number) {
  const viewport = window.innerHeight;
  const baseMin = Math.min(240, Math.max(160, viewport * 0.3));
  return {
    minHeight: Math.min(baseMin, currentHeight),
    maxHeight: Math.max(baseMin, viewport * 0.92),
  };
}

function startSheetDrag(event: PointerEvent) {
  if (!props.mobileSheet || event.button !== 0) return;
  const dialog = dialogRef.value;
  if (!dialog) return;
  const startHeight = dialog.getBoundingClientRect().height;
  const bounds = sheetBounds(startHeight);
  sheetDrag = {
    pointerId: event.pointerId,
    startY: event.clientY,
    startHeight,
    ...bounds,
  };
  const handle = event.currentTarget as HTMLElement;
  handle.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function moveSheetDrag(event: PointerEvent) {
  if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
  const next = sheetDrag.startHeight + (sheetDrag.startY - event.clientY);
  sheetHeight.value = Math.min(Math.max(next, sheetDrag.minHeight), sheetDrag.maxHeight);
  event.preventDefault();
}

function endSheetDrag(event: PointerEvent) {
  if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
  const handle = event.currentTarget as HTMLElement;
  if (handle.hasPointerCapture?.(event.pointerId)) {
    handle.releasePointerCapture(event.pointerId);
  }
  sheetDrag = null;
}

function adjustSheetHeight(delta: number) {
  const dialog = dialogRef.value;
  if (!dialog) return;
  const current = sheetHeight.value ?? dialog.getBoundingClientRect().height;
  const bounds = sheetBounds(current);
  sheetHeight.value = Math.min(Math.max(current + delta, bounds.minHeight), bounds.maxHeight);
}

function onSheetHandleKeydown(event: KeyboardEvent) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  adjustSheetHeight(event.key === "ArrowUp" ? 32 : -32);
}

const dialogClass = computed(() =>
  cn(
    "ww-dialog-content relative flex max-h-[85vh] w-[calc(100vw-2rem)] max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-card p-5 text-card-foreground shadow-xl",
    props.mobileFullscreen && "ww-dialog-mobile-fullscreen",
    props.mobileSheet && "ww-dialog-mobile-sheet",
    props.contentClass,
  ),
);
</script>

<template>
  <NModal
    :show="props.open"
    display-directive="if"
    transform-origin="center"
    @update:show="(v: boolean) => emit('update:open', v)"
    @after-leave="emit('after-leave')"
  >
    <div
      ref="dialogRef"
      role="dialog"
      aria-modal="true"
      :aria-label="props.title ?? '对话框'"
      :aria-describedby="props.description ? descriptionId : undefined"
      :class="dialogClass"
      :style="sheetStyle"
    >
      <button
        v-if="props.mobileSheet"
        type="button"
        class="ww-sheet-handle"
        aria-label="拖动调整面板高度"
        title="拖动调整面板高度"
        @pointerdown="startSheetDrag"
        @pointermove="moveSheetDrag"
        @pointerup="endSheetDrag"
        @pointercancel="endSheetDrag"
        @keydown="onSheetHandleKeydown"
      />
      <div v-if="props.title" class="flex flex-col gap-1.5 text-left">
        <h2 class="m-0 text-base font-semibold leading-none">{{ props.title }}</h2>
        <p
          v-if="props.description"
          :id="descriptionId"
          class="m-0 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]"
        >
          {{ props.description }}
        </p>
      </div>
      <slot />
      <div v-if="$slots.footer" class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <slot name="footer" />
      </div>
      <button
        type="button"
        aria-label="关闭对话框"
        @click="emit('update:open', false)"
        class="ww-dialog-close absolute right-3 top-3 rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      >
        <X class="size-4" />
      </button>
    </div>
  </NModal>
</template>
