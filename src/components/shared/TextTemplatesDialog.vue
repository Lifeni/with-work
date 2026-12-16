<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { FileText, Pencil, Plus, Trash } from "@vicons/tabler";
import Badge from "@/components/ui/badge.vue";
import ManagerDialogFrame from "@/components/shared/ManagerDialogFrame.vue";
import ConfirmDialog from "@/components/shared/ConfirmDialog.vue";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import Textarea from "@/components/ui/textarea.vue";
import { uid } from "@/lib/utils";
import { exportTextTemplates, parseTextTemplates } from "@/lib/backup";
import { useJsonFileImport } from "@/hooks/useJsonFileImport";
import { useTextTemplatesStore } from "@/stores/textTemplates";
import { useToastStore } from "@/stores/toast";
import type { TextTemplate } from "@/types";

interface Props {
  open: boolean;
  /** 打开时若提供，直接进入该模板的编辑状态 */
  editId?: string | null;
}

const props = withDefaults(defineProps<Props>(), { editId: null });
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const templatesStore = useTextTemplatesStore();
const toast = useToastStore().push;

const name = ref("");
const content = ref("");
const group = ref("");
const editingId = ref<string | null>(null);
const pendingDeleteId = ref<string | null>(null);
const pendingImport = ref<TextTemplate[] | null>(null);
const appliedEditId = ref<string | null>(null);

const pendingDeleteName = computed(() => {
  if (!pendingDeleteId.value) return null;
  return (
    templatesStore.templates.find((template) => template.id === pendingDeleteId.value)?.name ?? ""
  );
});
const pendingDeleteDescription = computed(() =>
  pendingDeleteName.value === null
    ? undefined
    : `确定删除文本模板「${pendingDeleteName.value}」吗？`,
);

watch(
  () => props.open,
  (open) => {
    if (!open) {
      appliedEditId.value = null;
      return;
    }
    if (props.editId && props.editId !== appliedEditId.value) {
      appliedEditId.value = props.editId;
      const t = templatesStore.templates.find((x) => x.id === props.editId);
      if (t) {
        editingId.value = t.id;
        name.value = t.name;
        content.value = t.text;
        group.value = t.group ?? "";
      }
    }
  },
  { immediate: true },
);

const resetForm = () => {
  name.value = "";
  content.value = "";
  group.value = "";
  editingId.value = null;
};

const startEdit = (t: TextTemplate) => {
  editingId.value = t.id;
  name.value = t.name;
  content.value = t.text;
  group.value = t.group ?? "";
};

const save = () => {
  if (!content.value.trim()) {
    toast("请输入模板文本");
    return;
  }
  const t: TextTemplate = {
    id: editingId.value ?? uid(),
    name:
      name.value.trim() ||
      (content.value.length > 12 ? `${content.value.slice(0, 12)}…` : content.value),
    text: content.value,
    group: group.value.trim() || undefined,
  };
  if (editingId.value) templatesStore.updateTemplate(t);
  else templatesStore.addTemplate(t);
  resetForm();
  toast("模板已保存");
};

const importTextTemplatesFile = useJsonFileImport<TextTemplate[]>(
  (raw) => {
    const result = parseTextTemplates(raw);
    return result.ok ? { ok: true, data: result.templates } : result;
  },
  (templates) => {
    pendingImport.value = templates;
  },
);

const onImportFile = (file: File) => void importTextTemplatesFile(file);

function confirmDelete() {
  if (pendingDeleteId.value) templatesStore.removeTemplate(pendingDeleteId.value);
  pendingDeleteId.value = null;
}
</script>

<template>
  <ManagerDialogFrame
    :open="props.open"
    title="自定义文本模板"
    description="一段可复用的文本，可拖拽或点击插入到编辑器；模板支持导入 / 导出。"
    import-label="导入模板"
    export-label="导出模板"
    :pending-delete-name="pendingDeleteName"
    delete-title="删除模板"
    :delete-description="pendingDeleteDescription"
    @update:open="(v: boolean) => emit('update:open', v)"
    @import-file="onImportFile"
    @export="exportTextTemplates"
    @confirm-delete="confirmDelete"
    @cancel-delete="pendingDeleteId = null"
  >
    <div class="space-y-2 rounded-md border border-border p-2.5">
      <div class="grid grid-cols-[1fr_180px] gap-2">
        <Input v-model="name" aria-label="模板名称" placeholder="模板名称（可选）" class="" />
        <Input v-model="group" aria-label="模板分组" placeholder="分组（可选）" class="" />
      </div>
      <Textarea
        v-model="content"
        :rows="4"
        aria-label="模板文本内容"
        placeholder="模板文本内容"
        class="font-mono"
      />
      <div class="flex items-center gap-2">
        <div class="flex-1" />
        <Button size="sm" class="h-7 text-xs" @click="save">
          <Plus class="size-3.5" />
          {{ editingId ? "更新模板" : "保存模板" }}
        </Button>
        <Button v-if="editingId" size="sm" variant="ghost" class="h-7 text-xs" @click="resetForm">
          取消编辑
        </Button>
      </div>
    </div>

    <div class="max-h-56 min-h-20 space-y-1.5 overflow-y-auto">
      <p
        v-if="templatesStore.templates.length === 0"
        class="py-4 text-center text-xs text-muted-foreground"
      >
        还没有模板，在上方添加第一个吧
      </p>
      <div
        v-for="t in templatesStore.templates"
        :key="t.id"
        class="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5"
      >
        <FileText class="size-3.5 shrink-0 text-muted-foreground" />
        <span class="w-32 shrink-0 truncate text-xs font-medium" :title="t.name">{{ t.name }}</span>
        <Badge v-if="t.group" variant="secondary" class="shrink-0 text-[9px]">{{ t.group }}</Badge>
        <span class="min-w-0 flex-1 truncate text-xs text-muted-foreground" :title="t.text">
          {{ t.text.replace(/\n/g, " ↵ ") }}
        </span>
        <Button variant="ghost" size="icon-sm" title="编辑" @click="startEdit(t)">
          <Pencil class="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="删除"
          tone="destructive"
          @click="pendingDeleteId = t.id"
        >
          <Trash class="size-3" />
        </Button>
      </div>
    </div>
  </ManagerDialogFrame>
  <ConfirmDialog
    :open="pendingImport !== null"
    title="导入文本模板"
    :description="
      pendingImport
        ? `将用导入的 ${pendingImport.length} 个模板覆盖当前 ${templatesStore.templates.length} 个模板，确定继续吗？`
        : undefined
    "
    confirm-text="覆盖导入"
    destructive
    @confirm="
      () => {
        if (pendingImport) {
          templatesStore.replaceAll(pendingImport);
          toast(`已导入 ${pendingImport.length} 个文本模板`);
        }
        pendingImport = null;
      }
    "
    @cancel="pendingImport = null"
  />
</template>
