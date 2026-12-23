<script setup lang="ts">
import { computed, useAttrs } from "vue";
import Button from "@/components/ui/button.vue";
import { cn } from "@/lib/utils";
import { useMobileLayout } from "@/hooks/useMobileLayout";

/**
 * Toggle：紧凑的开关键，底层复用 Naive n-button。
 * Naive 的 NSwitch / NCheckbox 体积不适合高密度工具栏，因此只保留按钮外观适配层。
 */
const props = withDefaults(
  defineProps<{ active?: boolean; type?: "button" | "submit"; iconOnly?: boolean }>(),
  {
    active: false,
    type: "button",
    iconOnly: false,
  },
);
const isMobileLayout = useMobileLayout();

const attrs = useAttrs();
const rest = (() => {
  const { class: _c, ...remain } = attrs as Record<string, unknown>;
  return remain;
})();
const mobileAriaLabel = computed(() => {
  const label = attrs["aria-label"] ?? attrs.title;
  return typeof label === "string" ? label : undefined;
});
</script>

<template>
  <button
    v-if="isMobileLayout"
    :type="props.type"
    :aria-pressed="props.active"
    :aria-label="mobileAriaLabel"
    :class="
      cn(
        'ww-toggle inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-[10px] px-2.5 text-xs font-medium transition-colors [&_svg]:size-3.5',
        props.iconOnly ? 'w-8 px-0' : '',
        props.active
          ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/15'
          : 'bg-muted/60 text-muted-foreground active:bg-muted',
        $attrs.class as string,
      )
    "
    v-bind="rest"
  >
    <slot />
  </button>
  <Button
    v-else
    :type="props.type"
    :variant="props.active ? 'default' : 'outline'"
    :size="props.iconOnly ? 'icon-sm' : 'sm'"
    :aria-pressed="props.active"
    :class="
      cn(
        'ww-toggle items-center justify-center text-xs font-medium [&_svg]:size-3.5',
        props.iconOnly ? 'h-7 w-7 px-0' : 'h-7 gap-1 px-2',
        $attrs.class as string,
      )
    "
    v-bind="rest"
  >
    <slot />
  </Button>
</template>
