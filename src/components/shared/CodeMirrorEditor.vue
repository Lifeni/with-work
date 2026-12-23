<script setup lang="ts">
import { markRaw, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { createCodeMirrorEditor, type CodeMirrorEditorAdapter } from "@/lib/editor/codemirror";
import type { EditorDocument, EditorInstance, EditorOptions } from "@/lib/editor/types";

const props = withDefaults(
  defineProps<{
    document: EditorDocument | null;
    theme?: string;
    options?: EditorOptions;
  }>(),
  { theme: "light", options: undefined },
);

const emit = defineEmits<{
  mount: [editor: EditorInstance];
  "document-change": [value: string, document: EditorDocument | null];
}>();

const host = ref<HTMLDivElement | null>(null);
let adapter: CodeMirrorEditorAdapter | null = null;

onMounted(() => {
  if (!host.value) return;
  adapter = markRaw(
    createCodeMirrorEditor({
      host: host.value,
      document: props.document,
      theme: props.theme,
      options: props.options,
      onDocumentChange: (value, document) => emit("document-change", value, document),
    }),
  );
  emit("mount", adapter);
});

watch(
  () => props.document,
  (document) => adapter?.setDocument(document),
);

watch(
  () => props.theme,
  (theme) => adapter?.setTheme(theme ?? "light"),
);

watch(
  () => props.options,
  (options) => adapter?.updateOptions(options ?? {}),
  { deep: true },
);

onBeforeUnmount(() => {
  adapter?.destroy();
  adapter = null;
});
</script>

<template>
  <div ref="host" class="h-full min-h-0 w-full flex-1 overflow-hidden" />
</template>
