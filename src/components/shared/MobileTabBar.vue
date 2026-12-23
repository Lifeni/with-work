<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { Dots, Download, Folder, Search, Settings, Trash, Upload } from "@vicons/tabler";
import { RouterLink, useRoute } from "vue-router";
import AppDialog from "@/components/ui/dialog.vue";
import WorkbenchDataActions from "@/components/shared/WorkbenchDataActions.vue";
import { TEXT_FILE_ACCEPT } from "@/lib/fileImport";
import { useTextFileOpen } from "@/hooks/useTextFileOpen";
import { useUiStore } from "@/stores/ui";
import { WORKBENCH_APPS } from "@/workbench/apps";

type DataActionsHandle = {
  chooseBackup: () => void;
  chooseRules: () => void;
  chooseTemplates: () => void;
  requestClearAll: () => void;
  downloadBackup: () => void;
  downloadRules: () => void;
  downloadTemplates: () => void;
  downloadWorkspace: () => void;
};

const route = useRoute();
const uiStore = useUiStore();
const { setTextFileElement, openTextFile, onTextFileChange } = useTextFileOpen();
const dataActionsRef = ref<DataActionsHandle | null>(null);
const moreOpen = ref(false);
const pendingMoreAction = ref<"command" | "settings" | "clear-all" | null>(null);
let moreActionTimer: number | null = null;

function scheduleMoreAction(action: "command" | "settings" | "clear-all") {
  if (moreActionTimer !== null) {
    window.clearTimeout(moreActionTimer);
    moreActionTimer = null;
  }
  pendingMoreAction.value = action;
  moreOpen.value = false;
  moreActionTimer = window.setTimeout(() => {
    moreActionTimer = null;
    if (pendingMoreAction.value === action) handleMoreAfterLeave();
  }, 320);
}

function handleMoreAfterLeave() {
  if (moreActionTimer !== null) {
    window.clearTimeout(moreActionTimer);
    moreActionTimer = null;
  }
  const action = pendingMoreAction.value;
  pendingMoreAction.value = null;
  if (action === "command") uiStore.setCommandPaletteOpen(true);
  else if (action === "settings") uiStore.setSettingsOpen(true);
  else if (action === "clear-all") dataActionsRef.value?.requestClearAll();
}

function openPanel(action: "command" | "settings") {
  scheduleMoreAction(action);
}

function openTextFileFromSheet() {
  moreOpen.value = false;
  void openTextFile();
}

function chooseImport(kind: "backup" | "rules" | "templates") {
  const actions = dataActionsRef.value;
  if (kind === "backup") actions?.chooseBackup();
  else if (kind === "rules") actions?.chooseRules();
  else actions?.chooseTemplates();
  moreOpen.value = false;
}

function download(kind: "backup" | "rules" | "templates" | "workspace") {
  moreOpen.value = false;
  const actions = dataActionsRef.value;
  if (kind === "backup") actions?.downloadBackup();
  else if (kind === "rules") actions?.downloadRules();
  else if (kind === "templates") actions?.downloadTemplates();
  else actions?.downloadWorkspace();
}

function requestClearAll() {
  scheduleMoreAction("clear-all");
}

onBeforeUnmount(() => {
  if (moreActionTimer !== null) {
    window.clearTimeout(moreActionTimer);
    moreActionTimer = null;
  }
});
</script>

<template>
  <nav
    aria-label="工作台应用"
    class="ww-mobile-tabbar flex w-full shrink-0 items-stretch border-t border-border/60 bg-card/95 shadow-[0_-1px_12px_rgb(0_0_0/0.04)] backdrop-blur-md"
  >
    <RouterLink
      v-for="app in WORKBENCH_APPS"
      :key="app.id"
      :to="app.entryPath"
      :aria-label="app.name"
      :aria-current="route.meta.appId === app.id ? 'page' : undefined"
      class="group relative flex h-16 min-w-0 flex-1 items-center justify-center transition-colors"
    >
      <span
        aria-hidden="true"
        class="flex h-9 w-14 items-center justify-center rounded-2xl transition-colors"
        :class="
          route.meta.appId === app.id
            ? 'bg-primary/10 text-primary'
            : 'text-muted-foreground group-hover:bg-muted group-hover:text-foreground'
        "
      >
        <component :is="app.icon" class="size-6" aria-hidden="true" />
      </span>
    </RouterLink>
    <button
      type="button"
      class="group relative flex h-16 min-w-0 flex-1 items-center justify-center text-muted-foreground transition-colors"
      aria-label="更多"
      aria-haspopup="dialog"
      :aria-expanded="moreOpen"
      @click="moreOpen = true"
    >
      <span
        aria-hidden="true"
        class="flex h-9 w-14 items-center justify-center rounded-2xl transition-colors group-hover:bg-muted group-hover:text-foreground"
      >
        <Dots class="size-6" aria-hidden="true" />
      </span>
    </button>
  </nav>

  <AppDialog
    :open="moreOpen"
    title="更多"
    mobile-sheet
    @update:open="moreOpen = $event"
    @after-leave="handleMoreAfterLeave"
  >
    <div class="flex flex-col gap-4">
      <section class="flex flex-col gap-1.5" aria-label="快捷操作">
        <h3 class="ww-sheet-section-label">快捷操作</h3>
        <div class="ww-sheet-group">
          <button type="button" class="ww-sheet-row" @click="openPanel('command')">
            <Search class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            命令面板
          </button>
          <button
            v-if="route.meta.appId === 'text'"
            type="button"
            class="ww-sheet-row"
            @click="openTextFileFromSheet"
          >
            <Folder class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            打开文本文件…
          </button>
          <button type="button" class="ww-sheet-row" @click="openPanel('settings')">
            <Settings class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            设置
          </button>
        </div>
      </section>

      <section class="flex flex-col gap-1.5" aria-label="导入数据">
        <h3 class="ww-sheet-section-label">导入</h3>
        <div class="ww-sheet-group">
          <button type="button" class="ww-sheet-row" @click="chooseImport('backup')">
            <Upload class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导入备份
          </button>
          <button type="button" class="ww-sheet-row" @click="chooseImport('rules')">
            <Upload class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导入替换规则
          </button>
          <button type="button" class="ww-sheet-row" @click="chooseImport('templates')">
            <Upload class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导入排序模板
          </button>
        </div>
      </section>

      <section class="flex flex-col gap-1.5" aria-label="导出数据">
        <h3 class="ww-sheet-section-label">导出</h3>
        <div class="ww-sheet-group">
          <button type="button" class="ww-sheet-row" @click="download('backup')">
            <Download class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导出全部备份
          </button>
          <button type="button" class="ww-sheet-row" @click="download('rules')">
            <Download class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导出替换规则
          </button>
          <button type="button" class="ww-sheet-row" @click="download('templates')">
            <Download class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导出排序模板
          </button>
          <button
            v-if="route.meta.appId === 'text'"
            type="button"
            class="ww-sheet-row"
            @click="download('workspace')"
          >
            <Download class="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
            导出当前工作区
          </button>
        </div>
      </section>

      <section class="flex flex-col gap-1.5" aria-label="危险操作">
        <div class="ww-sheet-group">
          <button type="button" class="ww-sheet-row ww-sheet-row--danger" @click="requestClearAll">
            <Trash class="size-[18px] shrink-0" aria-hidden="true" />
            清空所有数据
          </button>
        </div>
      </section>
    </div>
  </AppDialog>

  <input
    :ref="setTextFileElement"
    type="file"
    :accept="TEXT_FILE_ACCEPT"
    class="hidden"
    @change="onTextFileChange"
  />
  <WorkbenchDataActions ref="dataActionsRef" />
</template>
