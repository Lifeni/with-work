<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from "vue";
import {
  AdjustmentsHorizontal,
  ArrowBackUp,
  ArrowForwardUp,
  EyeOff,
  PlayerPlay,
  Settings,
} from "@vicons/tabler";
import { NDropdown } from "naive-ui";
import Button from "@/components/ui/button.vue";
import AppDialog from "@/components/ui/dialog.vue";
import ToolDialog from "@/components/shared/ToolDialog.vue";
import ToolbarVisibilityMenu from "@/components/shared/ToolbarVisibilityMenu.vue";
import {
  dropdownMenuProps,
  dropdownNodeProps,
  focusFirstDropdownItem,
  restoreDropdownTriggerFocus,
  toDropdownOptions,
} from "@/components/ui/dropdown";
import { applyTool } from "@/lib/applyTool";
import { getActiveEditor } from "@/lib/editorBridge";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { useSettingsStore } from "@/stores/settings";
import { useToastStore } from "@/stores/toast";
import { tools, type GlobalTool, type ToolCategory } from "@/tools/registry";
import type { ToolbarVisibilityGroup } from "@/tools/toolbarVisibility";

/**
 * 悬浮工具栏：跟随聚焦的编辑器，悬浮在其底部。
 * 文本工具（选区优先，无选区处理全文，Ctrl+Z 可撤销）+ 撤销/重做。
 */
const toast = useToastStore().push;
const settingsStore = useSettingsStore();
const isMobileLayout = useMobileLayout();

const dialogTool = ref<GlobalTool | null>(null);
const toolsOpen = ref(false);
const pendingMobileTool = ref<GlobalTool | null>(null);
const pendingMobileFocusRestore = ref(false);
let mobileFocusTimer: number | null = null;
const contextTool = ref<GlobalTool | null>(null);
const contextShow = ref(false);
const contextX = ref(0);
const contextY = ref(0);
let contextTrigger: HTMLElement | null = null;
const contextMenuProps = dropdownMenuProps("工具操作菜单");

const TOOL_CATEGORIES: ToolCategory[] = ["行处理", "文本转换", "分割与规则"];
const toolGroups = TOOL_CATEGORIES.map((category) => ({
  key: category,
  label: category,
  items: tools.filter((tool) => tool.category === category),
}));
const visibilityGroups: ToolbarVisibilityGroup[] = TOOL_CATEGORIES.map((category) => ({
  key: category,
  label: category,
  items: tools
    .filter((tool) => tool.category === category)
    .map((tool) => ({ id: tool.id, label: tool.name, icon: tool.icon })),
}));
const defaultHiddenToolIds = tools.filter((tool) => tool.defaultHidden).map((tool) => tool.id);
const visibleTools = computed(() =>
  tools.filter((tool) => !settingsStore.hiddenTextToolIds.includes(tool.id)),
);
const contextMenuOptions = computed(() =>
  toDropdownOptions([
    ...(contextTool.value
      ? [
          { key: "run", label: "运行工具", icon: PlayerPlay },
          ...(contextTool.value.needsConfig
            ? [{ key: "configure", label: "打开配置…", icon: Settings }]
            : []),
          { key: "separator", divider: true },
          { key: "hide", label: "从工具栏隐藏", icon: EyeOff },
        ]
      : []),
  ]),
);

function runHistoryCommand(handlerId: "undo" | "redo") {
  const editor = getActiveEditor();
  if (!editor) return;
  editor.trigger("toolbar", handlerId, null);
  editor.focus();
}
const undoFocused = () => runHistoryCommand("undo");
const redoFocused = () => runHistoryCommand("redo");

function runTool(tool: GlobalTool) {
  if (tool.needsConfig) {
    dialogTool.value = tool;
    return;
  }
  const res = applyTool(tool, (input) => tool.run(input));
  if (res) toast(res.message);
}

function runToolFromMobile(tool: GlobalTool) {
  if (tool.needsConfig) {
    pendingMobileFocusRestore.value = false;
    pendingMobileTool.value = tool;
    toolsOpen.value = false;
    return;
  }
  pendingMobileFocusRestore.value = true;
  toolsOpen.value = false;
  runTool(tool);
  if (mobileFocusTimer !== null) window.clearTimeout(mobileFocusTimer);
  mobileFocusTimer = window.setTimeout(() => {
    mobileFocusTimer = null;
    restorePendingMobileFocus();
  }, 320);
}

function handleToolsDialogAfterLeave() {
  if (mobileFocusTimer !== null) {
    window.clearTimeout(mobileFocusTimer);
    mobileFocusTimer = null;
  }
  const tool = pendingMobileTool.value;
  pendingMobileTool.value = null;
  if (tool) {
    pendingMobileFocusRestore.value = false;
    dialogTool.value = tool;
    return;
  }
  if (pendingMobileFocusRestore.value) {
    restorePendingMobileFocus();
  }
}

function restorePendingMobileFocus() {
  if (!pendingMobileFocusRestore.value) return;
  pendingMobileFocusRestore.value = false;
  const editor = getActiveEditor();
  window.setTimeout(() => editor?.focus(), 0);
}

onUnmounted(() => {
  if (mobileFocusTimer !== null) {
    window.clearTimeout(mobileFocusTimer);
    mobileFocusTimer = null;
  }
});

function updateHiddenTextTools(ids: string[]) {
  settingsStore.setHiddenTextToolIds(ids);
}

function openToolContextMenu(event: MouseEvent, tool: GlobalTool) {
  event.preventDefault();
  event.stopPropagation();
  contextTool.value = tool;
  contextTrigger = event.currentTarget as HTMLElement;
  contextShow.value = false;
  void nextTick(() => {
    contextX.value = event.clientX;
    contextY.value = event.clientY;
    contextShow.value = true;
    focusFirstDropdownItem(contextTrigger);
  });
}

function openToolContextFromKeyboard(event: KeyboardEvent, tool: GlobalTool) {
  if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
  event.preventDefault();
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  contextTool.value = tool;
  contextTrigger = event.currentTarget as HTMLElement;
  contextShow.value = false;
  void nextTick(() => {
    contextX.value = rect.left;
    contextY.value = rect.bottom;
    contextShow.value = true;
    focusFirstDropdownItem(contextTrigger);
  });
}

function selectToolContext(key: string | number) {
  const tool = contextTool.value;
  contextShow.value = false;
  if (!tool) return;

  if (key === "run") {
    runTool(tool);
  } else if (key === "configure") {
    dialogTool.value = tool;
  } else if (key === "hide") {
    settingsStore.setHiddenTextToolIds([...settingsStore.hiddenTextToolIds, tool.id]);
    toast(`已从工具栏隐藏「${tool.name}」`);
  }
  restoreDropdownTriggerFocus();
}
</script>

<template>
  <template v-if="isMobileLayout">
    <div
      role="toolbar"
      aria-label="悬浮工具栏"
      class="relative mx-2 mb-2 mt-1.5 flex shrink-0 items-center gap-1 rounded-[14px] border border-border/70 bg-card/95 p-1 shadow-lg backdrop-blur ww-pop-in"
    >
      <Button
        variant="ghost"
        size="sm"
        class="!h-9 min-w-0 flex-1 gap-1.5 px-2 text-xs"
        title="撤销"
        @click="undoFocused"
      >
        <ArrowBackUp class="size-3.5" aria-hidden="true" />
        撤销
      </Button>
      <Button
        variant="ghost"
        size="sm"
        class="!h-9 min-w-0 flex-1 gap-1.5 px-2 text-xs"
        title="重做"
        @click="redoFocused"
      >
        <ArrowForwardUp class="size-3.5" aria-hidden="true" />
        重做
      </Button>
      <Button
        variant="ghost"
        size="sm"
        class="!h-9 min-w-0 flex-1 gap-1.5 !bg-muted/70 px-2 text-xs"
        title="文本工具"
        @click="toolsOpen = true"
      >
        <AdjustmentsHorizontal class="size-3.5" aria-hidden="true" />
        文本工具
      </Button>
    </div>

    <AppDialog
      :open="toolsOpen"
      title="文本工具"
      mobile-sheet
      @update:open="toolsOpen = $event"
      @after-leave="handleToolsDialogAfterLeave"
    >
      <p class="m-0 text-xs leading-relaxed text-muted-foreground">
        工具作用于当前高亮的编辑器：有选区时只处理选区，否则处理全文，执行后可撤销。
      </p>
      <div class="flex flex-col gap-3">
        <section
          v-for="group in toolGroups"
          :key="group.key"
          :aria-label="group.label"
          class="flex flex-col gap-1.5"
        >
          <h3 class="ww-sheet-section-label">{{ group.label }}</h3>
          <div class="ww-sheet-group">
            <button
              v-for="tool in group.items"
              :key="tool.id"
              type="button"
              class="ww-sheet-row"
              @click="runToolFromMobile(tool)"
            >
              <component
                :is="tool.icon"
                class="size-[18px] shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-medium">{{ tool.name }}</span>
                <span class="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {{ tool.description }}
                </span>
              </span>
            </button>
          </div>
        </section>
      </div>
    </AppDialog>

    <ToolDialog :key="dialogTool?.id ?? 'none'" :tool="dialogTool" @close="dialogTool = null" />
  </template>

  <template v-else>
    <div
      role="toolbar"
      aria-label="悬浮工具栏"
      class="pointer-events-auto absolute bottom-2 left-1/2 z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-card px-1.5 py-1 shadow-lg no-scrollbar ww-pop-in"
    >
      <!-- 文本工具（选区优先，无选区处理全文） -->
      <template v-for="t in visibleTools" :key="t.id">
        <Button
          variant="ghost"
          size="icon-sm"
          :title="t.name"
          @click="runTool(t)"
          @contextmenu="openToolContextMenu($event, t)"
          @keydown="openToolContextFromKeyboard($event, t)"
          class="shrink-0"
        >
          <component :is="t.icon" />
        </Button>
      </template>

      <ToolbarVisibilityMenu
        :groups="visibilityGroups"
        :hidden-ids="settingsStore.hiddenTextToolIds"
        :default-hidden-ids="defaultHiddenToolIds"
        title="自定义文字工具栏"
        @update:hiddenIds="updateHiddenTextTools"
      />

      <span class="mx-0.5 h-4 w-px shrink-0 bg-border" />

      <Button
        variant="ghost"
        size="icon-sm"
        title="撤销 (Ctrl+Z)"
        class="shrink-0"
        @click="undoFocused"
      >
        <ArrowBackUp />
      </Button>
      <Button variant="ghost" size="icon-sm" title="重做" class="shrink-0" @click="redoFocused">
        <ArrowForwardUp />
      </Button>
    </div>

    <NDropdown
      trigger="manual"
      size="small"
      placement="bottom-start"
      :show="contextShow"
      :x="contextX"
      :y="contextY"
      :options="contextMenuOptions"
      :menu-props="contextMenuProps"
      :node-props="dropdownNodeProps"
      @select="selectToolContext"
      @update:show="
        (show: boolean) => {
          contextShow = show;
          if (!show) restoreDropdownTriggerFocus();
        }
      "
      @clickoutside="
        () => {
          contextShow = false;
          restoreDropdownTriggerFocus();
        }
      "
    />

    <ToolDialog :key="dialogTool?.id ?? 'none'" :tool="dialogTool" @close="dialogTool = null" />
  </template>
</template>
