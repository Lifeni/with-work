<script setup lang="ts">
import { computed, useAttrs } from "vue";
import { NButton, NTooltip } from "naive-ui";
import { cn } from "@/lib/utils";

defineOptions({ inheritAttrs: false });

/**
 * Button：Naive UI n-button 的薄封装，保持原有 variant/size 语义。
 * - 尺寸映射：default→medium、sm→small、lg→large；图标按钮使用固定宽高的圆角矩形。
 * - title 转为 aria-label；图标按钮使用 Naive tooltip，带文字按钮保留原生 title。
 * - 激活态使用 ww-active 类（通过 CSS 变量覆盖 Naive 按钮色，避免被库样式覆盖）。
 * - Naive 注入的无层 `.n-button` 样式优先于 Tailwind 工具层；传布局类需用 `!` 前缀（如 `!mt-4 !w-full`）。
 */

const props = withDefaults(
  defineProps<{
    type?: "button" | "submit" | "reset";
    /** 渲染标签；外链按钮使用 a，视觉与普通按钮保持一致 */
    tag?: keyof HTMLElementTagNameMap;
    variant?: "default" | "secondary" | "outline" | "ghost" | "destructive";
    size?: "default" | "sm" | "lg" | "icon" | "icon-sm";
    /** 文本色语义；destructive 用于描边/幽灵形态的危险操作 */
    tone?: "default" | "destructive";
    /** 激活态：通过内联 CSS 变量覆盖按钮底色（Naive 按钮样式是内联变量，CSS 类无法覆盖） */
    active?: boolean;
    /** 非 icon 尺寸但在某些断点只显示图标时，可强制启用 tooltip */
    tooltip?: boolean;
  }>(),
  {
    type: "button",
    tag: "button",
    variant: "default",
    size: "default",
    tone: "default",
    active: false,
    tooltip: false,
  },
);

const attrs = useAttrs();
const tooltipText = computed(() => {
  const title = attrs.title;
  return typeof title === "string" && title.trim() ? title : undefined;
});

const naiveType = computed(() => {
  switch (props.variant) {
    case "secondary":
      return "default";
    case "outline":
      return "tertiary";
    case "ghost":
      return "tertiary";
    case "destructive":
      return "error";
    default:
      return "primary";
  }
});

// 除 ghost（框架中的 text 型操作）外，按钮都显式采用 Naive 有边框形态。
const bordered = computed(() => props.variant !== "ghost");

const naiveSize = computed(() => {
  switch (props.size) {
    case "sm":
      return "small";
    case "lg":
      return "large";
    case "icon":
      return "medium";
    case "icon-sm":
      return "small";
    default:
      return "medium";
  }
});

// 图标按钮：统一圆角矩形（不用 Naive 的 circle，避免圆形/矩形混用）；
// 固定宽高 + 去掉内边距保证图标完全居中（配合 index.css 的 .ww-icon-btn 强制规则）
const isIconSize = computed(() => props.size === "icon" || props.size === "icon-sm");
const useTooltip = computed(
  () => (isIconSize.value || props.tooltip) && Boolean(tooltipText.value),
);
const sizeStyle = computed(() => {
  if (props.size === "icon") return { width: "36px", height: "36px" };
  if (props.size === "icon-sm") return { width: "28px", height: "28px" };
  return undefined;
});

// 次级/幽灵/描边按钮的图标与文字统一为 muted 灰色系（hover 转 accent）
const mutedStyle = computed(() => {
  if (props.variant === "default" || props.variant === "destructive" || props.active)
    return undefined;
  if (props.tone === "destructive") {
    return {
      "--n-text-color": "var(--destructive)",
      "--n-text-color-hover": "var(--destructive)",
      "--n-text-color-pressed": "var(--destructive)",
      "--n-text-color-focus": "var(--destructive)",
    };
  }
  return {
    "--n-text-color": "var(--muted-foreground)",
    "--n-text-color-hover": "var(--accent-foreground)",
    "--n-text-color-pressed": "var(--accent-foreground)",
    "--n-text-color-focus": "var(--accent-foreground)",
  };
});

const activeStyle = computed(() =>
  props.active
    ? {
        "--n-color": "var(--accent)",
        "--n-color-hover": "var(--accent)",
        "--n-color-pressed": "var(--accent)",
        "--n-color-focus": "var(--accent)",
        "--n-text-color": "var(--accent-foreground)",
        "--n-text-color-hover": "var(--accent-foreground)",
        "--n-text-color-pressed": "var(--accent-foreground)",
        "--n-ripple-color": "var(--accent-foreground)",
      }
    : undefined,
);

/** 合并激活态与尺寸样式（数字按钮统一紧凑字号；图标按钮去内边距并作用 muted 色） */
const mergedStyle = computed(() => {
  const base = { "--n-font-size": "12px" } as Record<string, string>;
  if (isIconSize.value) {
    base["--n-padding-left"] = "0";
    base["--n-padding-right"] = "0";
  }
  const muted = mutedStyle.value;
  if (muted) Object.assign(base, muted);
  if (props.active) Object.assign(base, activeStyle.value);
  if (sizeStyle.value) Object.assign(base, sizeStyle.value);
  return base;
});

// 分离 title（tooltip / 原生 title + aria-label），class 单独合并
const forwarding = computed(() => {
  const {
    title,
    disabled,
    class: _cls,
    "aria-label": ariaLabelAttr,
    ...rest
  } = attrs as Record<string, unknown>;
  const titleVal = typeof title === "string" ? title : undefined;
  const explicitAriaLabel = typeof ariaLabelAttr === "string" ? ariaLabelAttr : undefined;
  return {
    title: titleVal,
    ariaLabel: explicitAriaLabel ?? titleVal,
    disabled: Boolean(disabled),
    rest: { ...rest, title: useTooltip.value ? undefined : titleVal },
    className: _cls,
  };
});
</script>

<template>
  <span class="contents">
    <NTooltip v-if="useTooltip" placement="top" :delay="250">
      <template #trigger>
        <NButton
          :tag="props.tag"
          :attr-type="props.tag === 'button' ? props.type : undefined"
          :type="naiveType"
          :size="naiveSize"
          :bordered="bordered"
          :disabled="forwarding.disabled"
          :aria-label="forwarding.ariaLabel"
          :style="mergedStyle"
          :class="
            cn(forwarding.className as string, 'shrink-0 align-middle', isIconSize && 'ww-icon-btn')
          "
          v-bind="forwarding.rest"
        >
          <slot />
        </NButton>
      </template>
      {{ tooltipText }}
    </NTooltip>
    <NButton
      v-else
      :tag="props.tag"
      :attr-type="props.tag === 'button' ? props.type : undefined"
      :type="naiveType"
      :size="naiveSize"
      :bordered="bordered"
      :disabled="forwarding.disabled"
      :aria-label="forwarding.ariaLabel"
      :style="mergedStyle"
      :class="cn(forwarding.className as string, 'align-middle', isIconSize && 'ww-icon-btn')"
      v-bind="forwarding.rest"
    >
      <slot />
    </NButton>
  </span>
</template>
