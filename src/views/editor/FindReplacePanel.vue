<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import type { EditorInstance } from "@/lib/editor/types";
import AppDialog from "@/components/ui/dialog.vue";
import Button from "@/components/ui/button.vue";
import ToolbarVisibilityMenu from "@/components/shared/ToolbarVisibilityMenu.vue";
import FindReplaceBar from "@/views/editor/FindReplaceBar.vue";
import ListToolsControls from "@/views/editor/ListToolsControls.vue";
import { EDITOR_TOOLBAR_GROUPS } from "@/views/editor/editorToolbarGroups";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { useSettingsStore } from "@/stores/settings";

interface Props {
  focusedEditor: EditorInstance | null;
}

defineProps<Props>();
const settingsStore = useSettingsStore();
const isMobileLayout = useMobileLayout();
const findReplaceRef = ref<InstanceType<typeof FindReplaceBar> | null>(null);
const mobileOpen = ref(false);
let focusFindOnOpen = false;

watch(isMobileLayout, (mobile) => {
  if (!mobile) mobileOpen.value = false;
});

function focusFindBar(attempt = 0) {
  void nextTick(() => {
    const input = document.querySelector<HTMLElement>(
      '#ww-mobile-editor-tools input[placeholder="查找"]',
    );
    if (findReplaceRef.value && input?.isConnected) {
      findReplaceRef.value.open();
      return;
    }
    if (attempt < 20) window.setTimeout(() => focusFindBar(attempt + 1), 20);
  });
}

watch(findReplaceRef, (bar) => {
  if (!bar || !focusFindOnOpen || !mobileOpen.value) return;
  focusFindOnOpen = false;
  focusFindBar();
});

function updateHiddenEditorToolbarItems(ids: string[]) {
  settingsStore.setHiddenEditorToolbarItems(ids);
}

function open() {
  if (isMobileLayout.value) {
    mobileOpen.value = true;
    focusFindOnOpen = true;
    if (findReplaceRef.value) {
      focusFindOnOpen = false;
      focusFindBar();
    }
    return;
  }
  findReplaceRef.value?.open();
}

defineExpose({ open });
</script>

<template>
  <AppDialog
    v-if="isMobileLayout"
    :open="mobileOpen"
    title="查找与工具"
    mobile-sheet
    @update:open="mobileOpen = $event"
  >
    <p class="m-0 text-xs leading-relaxed text-muted-foreground">
      在当前高亮的编辑器中进行查找替换，或对选区/全文执行分割、组合与排序。
    </p>
    <div id="ww-mobile-editor-tools" class="min-w-0">
      <div
        data-ww-toolbar
        role="toolbar"
        aria-label="文本查找与处理"
        class="flex min-w-0 flex-col gap-3 rounded-2xl border border-border/60 bg-card p-3.5"
      >
        <FindReplaceBar ref="findReplaceRef" :focused-editor="focusedEditor" />
        <ListToolsControls :focused-editor="focusedEditor" />
      </div>
    </div>
    <template #footer>
      <div class="flex w-full items-center gap-2">
        <ToolbarVisibilityMenu
          :groups="EDITOR_TOOLBAR_GROUPS"
          :hidden-ids="settingsStore.hiddenEditorToolbarItems"
          title="自定义查找与工具栏"
          trigger-variant="outline"
          trigger-label="显示项目"
          trigger-class="!h-10"
          @update:hiddenIds="updateHiddenEditorToolbarItems"
        />
        <Button class="!h-10 flex-1" @click="mobileOpen = false">完成</Button>
      </div>
    </template>
  </AppDialog>

  <div v-else class="rounded-lg border border-border bg-card p-1.5">
    <div class="flex min-w-0 items-center gap-1.5">
      <div
        data-ww-toolbar
        role="toolbar"
        aria-label="文本查找与处理"
        class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 2xl:flex-nowrap"
      >
        <FindReplaceBar ref="findReplaceRef" :focused-editor="focusedEditor" />
        <ListToolsControls :focused-editor="focusedEditor" />
      </div>
      <ToolbarVisibilityMenu
        :groups="EDITOR_TOOLBAR_GROUPS"
        :hidden-ids="settingsStore.hiddenEditorToolbarItems"
        title="自定义顶部工具栏"
        trigger-variant="outline"
        @update:hiddenIds="updateHiddenEditorToolbarItems"
      />
    </div>
  </div>
</template>
