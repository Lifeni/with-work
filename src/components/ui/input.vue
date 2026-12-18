<script setup lang="ts">
import { computed, ref, useAttrs } from "vue";
import { NInput } from "naive-ui";
import { cn } from "@/lib/utils";

/** Input：Naive n-input 封装（默认 small 尺寸，紧凑工具栏排版） */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{ modelValue?: string }>(), { modelValue: "" });
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const attrs = useAttrs();
const nInputRef = ref<InstanceType<typeof NInput> | null>(null);

const NATIVE_INPUT_ATTRS = new Set([
  "id",
  "name",
  "autocomplete",
  "autocapitalize",
  "inputmode",
  "spellcheck",
]);
const NATIVE_PICKER_TYPES = new Set(["date", "time", "datetime-local", "month", "week"]);

const inputProps = computed(() => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith("aria-") || NATIVE_INPUT_ATTRS.has(key)) result[key] = value;
  }
  return result;
});

const rootAttrs = computed(() => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (
      key === "class" ||
      key === "placeholder" ||
      key.startsWith("aria-") ||
      NATIVE_INPUT_ATTRS.has(key)
    ) {
      continue;
    }
    result[key] = value;
  }
  return result;
});

// 原生日期/时间控件自带浏览器占位，不能再叠加 Naive 的默认“请输入”浮层
const resolvedPlaceholder = computed<string | undefined>(() => {
  if (typeof attrs.type === "string" && NATIVE_PICKER_TYPES.has(attrs.type)) return "";
  return typeof attrs.placeholder === "string" ? attrs.placeholder : undefined;
});

function onUpdate(value: string) {
  emit("update:modelValue", value);
}

function focus() {
  nInputRef.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <NInput
    ref="nInputRef"
    :value="props.modelValue"
    :style="{ '--n-font-size': '12px' }"
    :class="cn(attrs.class as string)"
    :input-props="inputProps"
    v-bind="rootAttrs"
    :placeholder="resolvedPlaceholder"
    bordered
    size="small"
    @update:value="onUpdate"
  />
</template>
