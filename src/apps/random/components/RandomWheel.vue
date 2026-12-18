<script setup lang="ts">
import { computed, type CSSProperties } from "vue";

const props = withDefaults(
  defineProps<{
    items: string[];
    rotation: number;
    durationMs?: number;
  }>(),
  { durationMs: 0 },
);

const CENTER = 160;
const RADIUS = 138;
const COLORS = [
  "var(--wheel-1)",
  "var(--wheel-2)",
  "var(--wheel-3)",
  "var(--wheel-4)",
  "var(--wheel-5)",
  "var(--wheel-6)",
];

function polar(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    x: CENTER + Math.cos(radians) * radius,
    y: CENTER + Math.sin(radians) * radius,
  };
}

function truncateLabel(label: string, maxChars: number) {
  return label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
}

const slices = computed(() => {
  const count = props.items.length;
  if (count === 0) return [];
  if (count === 1) {
    return [
      {
        d: `M ${CENTER} ${CENTER - RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTER} ${CENTER + RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTER} ${CENTER - RADIUS} Z`,
        fill: COLORS[0]!,
        label: truncateLabel(props.items[0]!, 10),
        labelX: CENTER,
        labelY: CENTER - RADIUS * 0.62,
        textRotate: 0,
      },
    ];
  }
  const step = 360 / count;
  return props.items.map((label, index) => {
    const start = -90 + index * step;
    const end = start + step;
    const mid = start + step / 2;
    const startPoint = polar(start, RADIUS);
    const endPoint = polar(end, RADIUS);
    const labelPoint = polar(mid, RADIUS * 0.62);
    const normalizedMid = ((mid % 360) + 360) % 360;
    let textRotate = normalizedMid;
    if (textRotate > 90 && textRotate < 270) textRotate -= 180;
    const maxChars = count <= 8 ? 6 : count <= 12 ? 5 : count <= 18 ? 4 : 3;
    return {
      d: `M ${CENTER} ${CENTER} L ${startPoint.x.toFixed(2)} ${startPoint.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${step > 180 ? 1 : 0} 1 ${endPoint.x.toFixed(2)} ${endPoint.y.toFixed(2)} Z`,
      fill: COLORS[index % COLORS.length]!,
      label: truncateLabel(label, maxChars),
      labelX: labelPoint.x,
      labelY: labelPoint.y,
      textRotate,
    };
  });
});

const labelFontSize = computed(() => {
  const count = props.items.length;
  if (count <= 8) return 14;
  if (count <= 12) return 13;
  if (count <= 18) return 11;
  return 10;
});

const wheelStyle = computed<CSSProperties>(() => ({
  transform: `rotate(${props.rotation}deg)`,
  transformOrigin: "160px 160px",
  transformBox: "view-box",
  transition:
    props.durationMs > 0 ? `transform ${props.durationMs}ms cubic-bezier(0.16, 1, 0.3, 1)` : "none",
}));
</script>

<template>
  <svg
    viewBox="0 0 320 320"
    class="mx-auto block h-auto w-full max-w-[360px] select-none"
    aria-hidden="true"
  >
    <circle
      :cx="CENTER"
      :cy="CENTER"
      :r="RADIUS + 6"
      fill="var(--card)"
      stroke="var(--muted-foreground)"
      stroke-width="2"
    />
    <g :style="wheelStyle">
      <path
        v-for="(slice, index) in slices"
        :key="index"
        :d="slice.d"
        :fill="slice.fill"
        stroke="var(--card)"
        stroke-width="1.5"
      />
      <text
        v-for="(slice, index) in slices"
        :key="`label-${index}`"
        :x="slice.labelX"
        :y="slice.labelY"
        :transform="`rotate(${slice.textRotate} ${slice.labelX} ${slice.labelY})`"
        text-anchor="middle"
        dominant-baseline="central"
        :font-size="labelFontSize"
        font-weight="600"
        fill="var(--wheel-label)"
      >
        {{ slice.label }}
      </text>
    </g>
    <circle
      :cx="CENTER"
      :cy="CENTER"
      r="30"
      fill="var(--card)"
      stroke="var(--border)"
      stroke-width="2"
    />
    <text
      :x="CENTER"
      :y="CENTER"
      text-anchor="middle"
      dominant-baseline="central"
      font-size="13"
      font-weight="600"
      fill="var(--foreground)"
    >
      {{ items.length ? "转" : "空" }}
    </text>
    <polygon
      points="160,30 149,8 171,8"
      fill="var(--foreground)"
      stroke="var(--card)"
      stroke-width="2"
    />
  </svg>
</template>
