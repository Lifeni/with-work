<script setup lang="ts">
import { computed, ref } from "vue";
import ConfirmDialog from "@/components/shared/ConfirmDialog.vue";
import {
  applyBackup,
  clearAllData,
  exportBackup,
  exportCurrentWorkspace,
  exportRules,
  exportTemplates,
  parseBackup,
  parseRules,
  parseTemplates,
} from "@/lib/backup";
import { useJsonFileImport } from "@/hooks/useJsonFileImport";
import { useRulesStore } from "@/stores/rules";
import { useTemplatesStore } from "@/stores/templates";
import { useToastStore } from "@/stores/toast";
import type { BackupData, ReplaceRule, SortTemplate } from "@/types";

const toast = useToastStore().push;
const pendingBackup = ref<BackupData | null>(null);
const pendingCollectionImport = ref<
  { kind: "rules"; items: ReplaceRule[] } | { kind: "templates"; items: SortTemplate[] } | null
>(null);
const confirmImport = ref(false);
const confirmClearAll = ref(false);
const clearingAll = ref(false);

const pendingCollectionDescription = computed(() => {
  const pending = pendingCollectionImport.value;
  if (!pending) return undefined;
  if (pending.kind === "rules") {
    return `将用导入的 ${pending.items.length} 条规则覆盖当前 ${useRulesStore().rules.length} 条规则，确定继续吗？`;
  }
  return `将用导入的 ${pending.items.length} 个模板覆盖当前 ${useTemplatesStore().templates.length} 个模板，确定继续吗？`;
});

const importBackupFile = useJsonFileImport<BackupData>(
  (raw) => {
    const result = parseBackup(raw);
    return result.ok ? { ok: true, data: result.data } : result;
  },
  (data) => {
    pendingBackup.value = data;
    confirmImport.value = true;
  },
);

const importRulesFile = useJsonFileImport<ReplaceRule[]>(
  (raw) => {
    const result = parseRules(raw);
    return result.ok ? { ok: true, data: result.rules } : result;
  },
  (rules) => {
    pendingCollectionImport.value = { kind: "rules", items: rules };
  },
);

const importTemplatesFile = useJsonFileImport<SortTemplate[]>(
  (raw) => {
    const result = parseTemplates(raw);
    return result.ok ? { ok: true, data: result.templates } : result;
  },
  (templates) => {
    pendingCollectionImport.value = { kind: "templates", items: templates };
  },
);

function pickJsonFile(handler: (file: File) => Promise<void>) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.className = "hidden";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.remove();
    if (file) void handler(file);
  });
  input.addEventListener("cancel", () => input.remove(), { once: true });
  document.body.append(input);
  input.click();
}

function chooseBackup() {
  pickJsonFile(importBackupFile);
}

function chooseRules() {
  pickJsonFile(importRulesFile);
}

function chooseTemplates() {
  pickJsonFile(importTemplatesFile);
}

function requestClearAll() {
  confirmClearAll.value = true;
}

function downloadBackup() {
  exportBackup();
}

function downloadRules() {
  exportRules();
}

function downloadTemplates() {
  exportTemplates();
}

function downloadWorkspace() {
  exportCurrentWorkspace();
}

async function confirmBackupImport() {
  if (pendingBackup.value) {
    await applyBackup(pendingBackup.value);
    toast("备份已导入");
  }
  confirmImport.value = false;
  pendingBackup.value = null;
}

function cancelBackupImport() {
  confirmImport.value = false;
  pendingBackup.value = null;
}

function confirmCollectionImport() {
  const pending = pendingCollectionImport.value;
  if (pending?.kind === "rules") {
    useRulesStore().replaceAll(pending.items);
    toast(`已导入 ${pending.items.length} 条替换规则`);
  } else if (pending?.kind === "templates") {
    useTemplatesStore().replaceAll(pending.items);
    toast(`已导入 ${pending.items.length} 个排序模板`);
  }
  pendingCollectionImport.value = null;
}

async function handleClearAll() {
  if (clearingAll.value) return;
  clearingAll.value = true;
  const cleared = await clearAllData();
  clearingAll.value = false;
  if (!cleared) {
    confirmClearAll.value = false;
    toast("清空失败，请稍后重试");
  }
}

defineExpose({
  chooseBackup,
  chooseRules,
  chooseTemplates,
  requestClearAll,
  downloadBackup,
  downloadRules,
  downloadTemplates,
  downloadWorkspace,
});
</script>

<template>
  <ConfirmDialog
    :open="confirmImport"
    title="导入备份"
    description="导入备份将覆盖工作区、暂存区、规则、模板、随机工具、日程任务与设置，并解除当前工作区的文件绑定，确定继续吗？"
    confirm-text="覆盖导入"
    destructive
    @confirm="confirmBackupImport"
    @cancel="cancelBackupImport"
  />
  <ConfirmDialog
    :open="pendingCollectionImport !== null"
    :title="pendingCollectionImport?.kind === 'templates' ? '导入排序模板' : '导入替换规则'"
    :description="pendingCollectionDescription"
    confirm-text="覆盖导入"
    destructive
    @confirm="confirmCollectionImport"
    @cancel="pendingCollectionImport = null"
  />
  <ConfirmDialog
    :open="confirmClearAll"
    title="清空所有数据"
    description="将删除本地保存的全部工作区、暂存区、规则、随机工具、日程任务与设置，此操作不可恢复。"
    confirm-text="全部清空"
    destructive
    @confirm="handleClearAll"
    @cancel="confirmClearAll = false"
  />
</template>
