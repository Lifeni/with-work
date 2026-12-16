<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { MergeView } from "@codemirror/merge";
import { createDiffEditorExtensions, reconfigureDiffEditorView } from "@/lib/editor/codemirror";
import type { EditorOptions } from "@/lib/editor/types";

const props = withDefaults(
  defineProps<{
    original: string;
    modified: string;
    originalLanguage?: string;
    modifiedLanguage?: string;
    originalLabel?: string;
    modifiedLabel?: string;
    theme?: string;
    options?: EditorOptions;
  }>(),
  {
    originalLanguage: "plaintext",
    modifiedLanguage: "plaintext",
    originalLabel: "原文",
    modifiedLabel: "修改后",
    theme: "light",
    options: undefined,
  },
);

const host = ref<HTMLDivElement | null>(null);
let merge: MergeView | null = null;

function normalizeLineSeparators(text: string) {
  return text.replace(/\r\n?/g, "\n");
}

function originalExtensions() {
  return createDiffEditorExtensions(props.originalLanguage, props.theme, {
    ...props.options,
    ariaLabel: props.originalLabel,
  });
}

function modifiedExtensions() {
  return createDiffEditorExtensions(props.modifiedLanguage, props.theme, {
    ...props.options,
    ariaLabel: props.modifiedLabel,
  });
}

onMounted(() => {
  if (!host.value) return;
  merge = new MergeView({
    a: { doc: normalizeLineSeparators(props.original), extensions: originalExtensions() },
    b: { doc: normalizeLineSeparators(props.modified), extensions: modifiedExtensions() },
    parent: host.value,
    orientation: "a-b",
    highlightChanges: true,
    gutter: true,
  });
});

function setDoc(side: "a" | "b", text: string) {
  const view = merge?.[side];
  const normalized = normalizeLineSeparators(text);
  if (!view || view.state.doc.toString() === normalized) return;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: normalized } });
}

watch(
  () => props.original,
  (value) => setDoc("a", value),
);
watch(
  () => props.modified,
  (value) => setDoc("b", value),
);
watch(
  () => [
    props.originalLanguage,
    props.modifiedLanguage,
    props.originalLabel,
    props.modifiedLabel,
    props.theme,
    props.options,
  ],
  () => {
    if (!merge) return;
    reconfigureDiffEditorView(merge.a, props.originalLanguage, props.theme, {
      ...props.options,
      ariaLabel: props.originalLabel,
    });
    reconfigureDiffEditorView(merge.b, props.modifiedLanguage, props.theme, {
      ...props.options,
      ariaLabel: props.modifiedLabel,
    });
  },
  { deep: true },
);

onBeforeUnmount(() => {
  merge?.destroy();
  merge = null;
});
</script>

<template>
  <div ref="host" class="h-full w-full overflow-hidden" />
</template>
