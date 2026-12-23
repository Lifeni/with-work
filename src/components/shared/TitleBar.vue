<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import {
  DotsVertical,
  LayoutSidebarLeftCollapse,
  LayoutSidebarLeftExpand,
  Pencil,
  Plus,
  Trash,
  X,
} from "@vicons/tabler";
import { NDropdown } from "naive-ui";
import Button from "@/components/ui/button.vue";
import AppDialog from "@/components/ui/dialog.vue";
import ConfirmDialog from "@/components/shared/ConfirmDialog.vue";
import {
  dropdownMenuProps,
  dropdownNodeProps,
  focusFirstDropdownItem,
  restoreDropdownTriggerFocus,
  toDropdownOptions,
  type DropdownItem,
} from "@/components/ui/dropdown";
import { cn } from "@/lib/utils";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { useWorkspaceStore } from "@/stores/workspace";
import { useUiStore } from "@/stores/ui";
import { useToastStore } from "@/stores/toast";
import type { Workspace } from "@/types";

/** 顶栏：暂存区开关 + 工作区标签页（新建/设置/数据入口已移至左侧品牌栏） */
const wsStore = useWorkspaceStore();
const uiStore = useUiStore();
const toast = useToastStore().push;
const isMobileLayout = useMobileLayout();

const renamingId = ref<string | null>(null);
const renameValue = ref("");
const confirmClearWorkspaces = ref(false);
const pendingCloseWorkspaces = ref<Workspace[]>([]);
const tabContextOpen = ref(false);
const tabContextX = ref(0);
const tabContextY = ref(0);
const tabContextId = ref<string | null>(null);
const mobileMenuOpen = ref(false);
const mobileTargetId = ref<string | null>(null);
const mobileMenuTrigger = ref<HTMLElement | null>(null);
const pendingMobileAction = ref<string | null>(null);
const renameInputRef = ref<HTMLInputElement | null>(null);
let tabContextTrigger: HTMLElement | null = null;
let mobileActionTimer: number | null = null;
const tabContextMenuProps = dropdownMenuProps("工作区操作菜单");

const tabContextIndex = computed(() =>
  wsStore.workspaces.findIndex((workspace) => workspace.id === tabContextId.value),
);
const tabContextOptions = computed(() => {
  const index = tabContextIndex.value;
  const items: DropdownItem[] = [
    { key: "rename", label: "重命名" },
    { key: "close", label: "关闭" },
    { key: "separator-1", divider: true },
    {
      key: "close-others",
      label: "关闭其他",
      disabled: wsStore.workspaces.length <= 1,
    },
    {
      key: "close-right",
      label: "关闭右侧",
      disabled: index < 0 || index >= wsStore.workspaces.length - 1,
    },
  ];
  return toDropdownOptions(items);
});
const pendingCloseDescription = computed(() => {
  const targets = pendingCloseWorkspaces.value;
  if (targets.length === 0) return "";
  if (targets.length === 1) {
    return `工作区「${targets[0].name}」中还有内容，确定关闭吗？关闭后将丢失这些内容。`;
  }
  const nonEmptyCount = targets.filter(
    (workspace) => workspace.left?.trim() || workspace.right?.trim(),
  ).length;
  return `将关闭 ${targets.length} 个工作区，其中 ${nonEmptyCount} 个还有内容。关闭后将丢失这些内容，确定继续吗？`;
});

const mobileTarget = computed(
  () =>
    wsStore.workspaces.find((workspace) => workspace.id === mobileTargetId.value) ??
    wsStore.workspaces.find((workspace) => workspace.id === wsStore.activeId) ??
    wsStore.workspaces[0],
);
const mobileWorkspaceActions = computed(() => [
  { key: "new", label: "新建工作区", icon: Plus },
  { key: "rename", label: "重命名当前", icon: Pencil },
  { key: "close", label: "关闭当前", icon: X },
  {
    key: "close-others",
    label: "关闭其他",
    icon: X,
    disabled: wsStore.workspaces.length <= 1,
  },
]);

function commitRename(id: string, fallback: string) {
  wsStore.renameWorkspace(id, renameValue.value.trim() || fallback);
  renamingId.value = null;
}

function setRenameInput(element: unknown) {
  renameInputRef.value = element instanceof HTMLInputElement ? element : null;
}

function focusRenameInput() {
  void nextTick(() => {
    window.setTimeout(() => {
      const input = renameInputRef.value;
      if (!input) return;
      input.focus();
      input.select();
      input.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }, 0);
  });
}

function closeWorkspaces(targets: Workspace[]) {
  if (targets.length === 0) return;
  if (targets.some((workspace) => workspace.left?.trim() || workspace.right?.trim())) {
    pendingCloseWorkspaces.value = targets;
    return;
  }
  for (const workspace of targets) wsStore.deleteWorkspace(workspace.id);
}

/** 关闭工作区：有内容时先确认，空工作区直接关闭 */
function requestCloseWorkspace(workspace: Workspace) {
  closeWorkspaces([workspace]);
}

function confirmCloseWorkspaces() {
  const count = pendingCloseWorkspaces.value.length;
  for (const workspace of pendingCloseWorkspaces.value) wsStore.deleteWorkspace(workspace.id);
  if (count > 0) toast(count === 1 ? "已关闭工作区" : `已关闭 ${count} 个工作区`);
  pendingCloseWorkspaces.value = [];
}

function openTabContextAt(workspace: Workspace, x: number, y: number, trigger?: HTMLElement) {
  if (isMobileLayout.value) {
    wsStore.setActive(workspace.id);
    uiStore.setSettingsOpen(false);
    mobileTargetId.value = workspace.id;
    mobileMenuTrigger.value = trigger ?? null;
    pendingMobileAction.value = null;
    mobileMenuOpen.value = true;
    return;
  }
  wsStore.setActive(workspace.id);
  uiStore.setSettingsOpen(false);
  tabContextTrigger = trigger ?? null;
  tabContextId.value = workspace.id;
  tabContextOpen.value = false;
  void nextTick(() => {
    tabContextX.value = x;
    tabContextY.value = y;
    tabContextOpen.value = true;
    focusFirstDropdownItem(tabContextTrigger);
  });
}

function openMobileWorkspaceMenu(event: MouseEvent) {
  const active =
    wsStore.workspaces.find((workspace) => workspace.id === wsStore.activeId) ??
    wsStore.workspaces[0];
  if (!active) return;
  const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  mobileMenuTrigger.value = trigger;
  mobileTargetId.value = active.id;
  pendingMobileAction.value = null;
  mobileMenuOpen.value = true;
}

function openTabContextMenu(event: MouseEvent, workspace: Workspace) {
  event.preventDefault();
  event.stopPropagation();
  openTabContextAt(workspace, event.clientX, event.clientY, event.currentTarget as HTMLElement);
}

function openTabContextFromKeyboard(event: KeyboardEvent, workspace: Workspace) {
  if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
  event.preventDefault();
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  openTabContextAt(workspace, rect.left + 24, rect.bottom, event.currentTarget as HTMLElement);
}

function handleTabKeydown(event: KeyboardEvent, workspace: Workspace) {
  openTabContextFromKeyboard(event, workspace);
  if (event.defaultPrevented || event.target !== event.currentTarget) return;

  const tabs = Array.from(
    (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
      '[role="tab"]',
    ) ?? [],
  );
  const currentIndex = tabs.indexOf(event.currentTarget as HTMLElement);
  if (currentIndex < 0) return;

  let nextIndex: number | null = null;
  if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
  else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = tabs.length - 1;
  if (nextIndex === null) return;

  event.preventDefault();
  const nextTab = tabs[nextIndex];
  const nextId = wsStore.workspaces[nextIndex]?.id;
  if (!nextTab || !nextId) return;
  wsStore.setActive(nextId);
  uiStore.setSettingsOpen(false);
  void nextTick(() => {
    nextTab.focus();
    nextTab.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  });
}

function selectTabContext(key: string) {
  tabContextOpen.value = false;
  const index = tabContextIndex.value;
  const target = wsStore.workspaces.find((workspace) => workspace.id === tabContextId.value);
  if (!target) return;

  switch (key) {
    case "new":
      wsStore.createWorkspace();
      break;
    case "rename":
      renamingId.value = target.id;
      renameValue.value = target.name;
      focusRenameInput();
      return;
    case "clear-all":
      confirmClearWorkspaces.value = true;
      break;
    case "close":
      requestCloseWorkspace(target);
      break;
    case "close-others":
      closeWorkspaces(wsStore.workspaces.filter((workspace) => workspace.id !== target.id));
      break;
    case "close-right":
      if (index >= 0) closeWorkspaces(wsStore.workspaces.slice(index + 1));
      break;
  }
  restoreDropdownTriggerFocus();
}

function selectMobileWorkspaceAction(key: string) {
  if (mobileActionTimer !== null) {
    window.clearTimeout(mobileActionTimer);
    mobileActionTimer = null;
  }
  if (key === "new") {
    pendingMobileAction.value = null;
    mobileMenuOpen.value = false;
    wsStore.createWorkspace();
    return;
  }
  pendingMobileAction.value = key;
  mobileMenuOpen.value = false;
  mobileActionTimer = window.setTimeout(() => {
    mobileActionTimer = null;
    if (pendingMobileAction.value === key) handleMobileMenuAfterLeave();
  }, 320);
}

function handleMobileMenuAfterLeave() {
  if (mobileActionTimer !== null) {
    window.clearTimeout(mobileActionTimer);
    mobileActionTimer = null;
  }
  const key = pendingMobileAction.value;
  pendingMobileAction.value = null;
  const target = mobileTarget.value;
  if (!key || !target) {
    mobileMenuTrigger.value?.focus();
    return;
  }

  let shouldFocusTrigger = true;
  switch (key) {
    case "new":
      wsStore.createWorkspace();
      break;
    case "rename":
      renamingId.value = target.id;
      renameValue.value = target.name;
      focusRenameInput();
      return;
    case "clear-all":
      confirmClearWorkspaces.value = true;
      shouldFocusTrigger = false;
      break;
    case "close":
      requestCloseWorkspace(target);
      if (pendingCloseWorkspaces.value.length > 0) shouldFocusTrigger = false;
      break;
    case "close-others":
      closeWorkspaces(wsStore.workspaces.filter((workspace) => workspace.id !== target.id));
      if (pendingCloseWorkspaces.value.length > 0) shouldFocusTrigger = false;
      break;
  }
  if (shouldFocusTrigger) {
    void nextTick(() => {
      if (mobileMenuTrigger.value?.isConnected) mobileMenuTrigger.value.focus();
    });
  }
}

onBeforeUnmount(() => {
  if (mobileActionTimer !== null) {
    window.clearTimeout(mobileActionTimer);
    mobileActionTimer = null;
  }
});

function onMobileMenuKeydown(event: KeyboardEvent) {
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

function updateTabContextOpen(show: boolean) {
  tabContextOpen.value = show;
  if (!show && !renamingId.value) restoreDropdownTriggerFocus();
}

function toggleStagingPanel() {
  const opening = !uiStore.stagingOpen;
  uiStore.setStagingOpen(opening);
  if (!opening || !window.matchMedia("(max-width: 1023px)").matches) return;
  void nextTick(() => {
    document
      .querySelector<HTMLElement>('#ww-staging-panel button[aria-label="折叠暂存区"]')
      ?.focus();
  });
}

/** 清空全部工作区（清完后自动新建一个空工作区） */
function clearWorkspaces() {
  for (const w of [...wsStore.workspaces]) wsStore.deleteWorkspace(w.id);
  confirmClearWorkspaces.value = false;
  toast("已清空全部工作区");
}
</script>

<template>
  <header
    :class="
      isMobileLayout
        ? 'flex h-[52px] shrink-0 items-stretch border-b border-border/60 bg-card/95 backdrop-blur'
        : 'flex min-h-9 shrink-0 items-stretch bg-card'
    "
  >
    <!-- 暂存区折叠 / 展开开关（暂存区在编辑器左侧） -->
    <div
      :class="
        isMobileLayout
          ? 'flex shrink-0 items-center px-1.5'
          : 'flex shrink-0 items-center border-b border-r border-border px-1.5'
      "
    >
      <Button
        variant="ghost"
        size="icon-sm"
        :class="isMobileLayout ? '!size-9' : undefined"
        :title="uiStore.stagingOpen ? '收起暂存区' : '展开暂存区'"
        aria-controls="ww-staging-panel"
        :aria-expanded="uiStore.stagingOpen"
        :active="uiStore.stagingOpen"
        @click="toggleStagingPanel"
      >
        <LayoutSidebarLeftCollapse v-if="uiStore.stagingOpen" />
        <LayoutSidebarLeftExpand v-else />
      </Button>
    </div>

    <!-- 工作区标签页（VS Code 风格：满高矩形，激活标签顶部高亮、底部与内容区相连） -->
    <div
      :class="
        isMobileLayout
          ? 'no-scrollbar flex min-w-0 flex-1 items-center overflow-x-auto px-1'
          : 'no-scrollbar flex min-w-0 flex-1 items-stretch overflow-x-auto'
      "
    >
      <div
        role="tablist"
        aria-label="工作区标签"
        :class="
          isMobileLayout ? 'flex shrink-0 items-center gap-1.5 py-2' : 'flex shrink-0 items-stretch'
        "
      >
        <template v-for="w in wsStore.workspaces" :key="w.id">
          <input
            v-if="renamingId === w.id"
            :ref="setRenameInput"
            v-model="renameValue"
            autofocus
            aria-label="重命名工作区"
            @blur="commitRename(w.id, w.name)"
            @keydown.enter="commitRename(w.id, w.name)"
            @keydown.esc="renamingId = null"
            :class="
              isMobileLayout
                ? 'h-8 w-36 shrink-0 rounded-[10px] border border-primary bg-background px-3 text-[13px] outline-none'
                : 'w-40 shrink-0 border-b border-primary bg-background px-3 text-xs outline-none'
            "
          />
          <div
            v-else
            role="tab"
            :aria-label="w.name"
            :aria-haspopup="isMobileLayout ? undefined : 'menu'"
            :aria-expanded="isMobileLayout ? undefined : tabContextOpen && tabContextId === w.id"
            :tabindex="w.id === wsStore.activeId ? 0 : -1"
            :aria-selected="w.id === wsStore.activeId"
            @click="
              () => {
                wsStore.setActive(w.id);
                uiStore.setSettingsOpen(false);
              }
            "
            @dblclick="
              () => {
                renamingId = w.id;
                renameValue = w.name;
              }
            "
            @contextmenu="openTabContextMenu($event, w)"
            @keydown="handleTabKeydown($event, w)"
            :class="
              cn(
                isMobileLayout
                  ? 'group relative flex h-8 min-w-0 max-w-44 shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-[10px] px-3 text-[13px] transition-colors'
                  : 'group relative flex min-w-36 max-w-52 shrink-0 cursor-pointer select-none items-center gap-1.5 pl-3 pr-1 text-xs transition-colors md:min-w-24',
                w.id === wsStore.activeId && !uiStore.settingsOpen
                  ? isMobileLayout
                    ? 'bg-primary/10 font-medium text-primary'
                    : 'border-r border-foreground/20 bg-background font-medium'
                  : isMobileLayout
                    ? 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                    : 'border-b border-r border-border/60 text-muted-foreground hover:bg-accent/60',
              )
            "
          >
            <span
              v-if="!isMobileLayout && w.id === wsStore.activeId && !uiStore.settingsOpen"
              class="absolute inset-x-0 top-0 h-0.5 bg-primary"
            />
            <span class="min-w-0 flex-1 truncate">{{ w.name }}</span>
            <!-- 关闭按钮：仅激活的工作区显示，靠近 tab 右缘 -->
            <button
              v-if="!isMobileLayout && w.id === wsStore.activeId && !uiStore.settingsOpen"
              type="button"
              aria-label="关闭工作区"
              @click.stop="requestCloseWorkspace(w)"
              class="flex size-6 shrink-0 items-center justify-center rounded-sm hover:bg-muted"
            >
              <X class="size-3" />
            </button>
          </div>
        </template>
      </div>
      <div
        :class="
          isMobileLayout
            ? 'flex shrink-0 items-center pl-1'
            : 'flex shrink-0 items-center border-b border-r border-border px-1.5'
        "
      >
        <Button
          variant="ghost"
          size="icon-sm"
          :class="isMobileLayout ? '!size-8' : undefined"
          title="新建工作区"
          @click="wsStore.createWorkspace()"
        >
          <Plus />
        </Button>
      </div>
      <!-- 空白区域补齐底部边线（与各 tab 的 border-b 连成一线） -->
      <div v-if="!isMobileLayout" aria-hidden class="min-w-4 flex-1 border-b border-border" />
    </div>

    <div
      :class="
        isMobileLayout
          ? 'flex shrink-0 items-center gap-1 px-1.5'
          : 'flex shrink-0 items-center gap-1 border-b border-l border-border px-2'
      "
    >
      <Button
        v-if="isMobileLayout"
        variant="ghost"
        size="icon-sm"
        class="!size-9"
        title="工作区操作"
        aria-haspopup="dialog"
        :aria-expanded="mobileMenuOpen"
        @click="openMobileWorkspaceMenu"
      >
        <DotsVertical />
      </Button>
      <Button
        v-else
        variant="ghost"
        size="icon-sm"
        title="清空工作区"
        @click="confirmClearWorkspaces = true"
      >
        <Trash />
      </Button>
    </div>

    <NDropdown
      trigger="manual"
      size="small"
      placement="bottom-start"
      :show="tabContextOpen"
      :x="tabContextX"
      :y="tabContextY"
      :options="tabContextOptions"
      :menu-props="tabContextMenuProps"
      :node-props="dropdownNodeProps"
      @select="selectTabContext"
      @update:show="updateTabContextOpen"
      @clickoutside="updateTabContextOpen(false)"
    />

    <AppDialog
      v-if="isMobileLayout"
      :open="mobileMenuOpen"
      title="工作区"
      mobile-sheet
      @update:open="mobileMenuOpen = $event"
      @after-leave="handleMobileMenuAfterLeave"
    >
      <p class="m-0 -mt-1 truncate text-xs text-muted-foreground">
        当前：{{ mobileTarget?.name ?? "工作区" }}
      </p>
      <div
        role="menu"
        aria-label="工作区操作"
        class="flex flex-col gap-3"
        @keydown="onMobileMenuKeydown"
      >
        <div class="ww-sheet-group">
          <button
            v-for="action in mobileWorkspaceActions"
            :key="action.key"
            type="button"
            role="menuitem"
            class="ww-sheet-row"
            :disabled="action.disabled"
            @click="selectMobileWorkspaceAction(action.key)"
          >
            <component
              :is="action.icon"
              class="size-[18px] shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            {{ action.label }}
          </button>
        </div>
        <div class="ww-sheet-group">
          <button
            type="button"
            role="menuitem"
            class="ww-sheet-row ww-sheet-row--danger"
            @click="selectMobileWorkspaceAction('clear-all')"
          >
            <Trash class="size-[18px] shrink-0" aria-hidden="true" />
            清空全部
          </button>
        </div>
      </div>
    </AppDialog>

    <ConfirmDialog
      :open="pendingCloseWorkspaces.length > 0"
      title="关闭工作区"
      :description="pendingCloseDescription"
      confirm-text="关闭"
      destructive
      @confirm="confirmCloseWorkspaces"
      @cancel="pendingCloseWorkspaces = []"
    />
    <ConfirmDialog
      :open="confirmClearWorkspaces"
      title="清空工作区"
      :description="`确定清空全部 ${wsStore.workspaces.length} 个工作区吗？清空后将自动新建一个空工作区。`"
      confirm-text="清空"
      destructive
      @confirm="clearWorkspaces"
      @cancel="confirmClearWorkspaces = false"
    />
  </header>
</template>
