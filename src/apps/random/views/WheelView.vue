<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { ChartPie, PlayerPlay, Refresh } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import Textarea from "@/components/ui/textarea.vue";
import Toggle from "@/components/ui/toggle.vue";
import RandomHistory from "@/apps/random/components/RandomHistory.vue";
import RandomMobileActionBar from "@/apps/random/components/RandomMobileActionBar.vue";
import RandomWheel from "@/apps/random/components/RandomWheel.vue";
import { parseUniqueLines, sameStringList } from "@/apps/random/tools";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { randomInt } from "@/lib/random";
import { RANDOM_WHEEL_OPTION_LIMIT } from "@/lib/randomState";
import { useRandomStore } from "@/stores/random";

const randomStore = useRandomStore();
const isMobile = useMobileLayout();
const optionsDraft = ref(randomStore.wheelOptions.join("\n"));
const rotation = ref(0);
const spinning = ref(false);
const selected = ref<string | null>(null);
const resultRevision = ref(0);
const stageSectionRef = ref<HTMLElement | null>(null);
let spinTimer: number | undefined;

const prefersReducedMotion =
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const durationMs = prefersReducedMotion ? 0 : 3200;

const available = computed(() =>
  randomStore.wheelRemovePicked
    ? randomStore.wheelOptions.filter((item) => !randomStore.wheelPicked.includes(item))
    : randomStore.wheelOptions,
);
const draftOptions = computed(() => parseUniqueLines(optionsDraft.value));
const draftWithinLimit = computed(() => draftOptions.value.length <= RANDOM_WHEEL_OPTION_LIMIT);
const remainingCount = computed(() =>
  draftWithinLimit.value ? available.value.length : draftOptions.value.length,
);
const displayedItems = ref<string[]>([...available.value]);

function resetDisplayedItems() {
  selected.value = null;
  displayedItems.value = [...available.value];
}

watch(optionsDraft, (value) => {
  const next = parseUniqueLines(value);
  if (next.length <= RANDOM_WHEEL_OPTION_LIMIT && !sameStringList(next, randomStore.wheelOptions)) {
    randomStore.setWheelOptions(next);
  }
  resetDisplayedItems();
});

watch(
  () => randomStore.wheelOptions,
  (options) => {
    if (sameStringList(parseUniqueLines(optionsDraft.value), options)) return;
    optionsDraft.value = options.join("\n");
  },
);

watch(
  () => randomStore.restoreRevision,
  () => {
    if (spinTimer !== undefined) {
      window.clearTimeout(spinTimer);
      spinTimer = undefined;
    }
    spinning.value = false;
    rotation.value = 0;
    resetDisplayedItems();
  },
);

const validationError = computed(() => {
  if (draftOptions.value.length < 2) return "请至少输入 2 个选项。";
  if (draftOptions.value.length > RANDOM_WHEEL_OPTION_LIMIT) {
    return `转盘最多支持 ${RANDOM_WHEEL_OPTION_LIMIT} 个选项，请精简后再抽取。`;
  }
  if (available.value.length < 2) return "可用选项不足 2 个，请恢复已抽选项或关闭“抽中后移出”。";
  return "";
});

function toggleRemovePicked() {
  randomStore.wheelRemovePicked = !randomStore.wheelRemovePicked;
  if (!randomStore.wheelRemovePicked) randomStore.resetWheelPicked();
  resetDisplayedItems();
}

function restoreOptions() {
  randomStore.resetWheelPicked();
  resetDisplayedItems();
}

function spin() {
  if (spinning.value || validationError.value) return;
  const items = [...available.value];
  displayedItems.value = items;
  selected.value = null;
  const winnerIndex = randomInt(0, items.length - 1);
  const sliceAngle = 360 / items.length;
  const targetModulo = (360 - (((winnerIndex + 0.5) * sliceAngle) % 360)) % 360;
  const currentModulo = ((rotation.value % 360) + 360) % 360;
  let delta = (targetModulo - currentModulo + 360) % 360;
  if (delta < 1) delta += 360;
  rotation.value += (5 + randomInt(0, 1)) * 360 + delta;
  spinning.value = true;
  selected.value = null;

  const finish = () => {
    const winner = items[winnerIndex]!;
    spinning.value = false;
    selected.value = winner;
    resultRevision.value += 1;
    randomStore.markWheelPicked(winner);
    randomStore.addHistory("wheel", `抽中：${winner}`);
    if (isMobile.value) {
      void nextTick(() => {
        stageSectionRef.value?.scrollIntoView?.({ block: "nearest", behavior: "auto" });
      });
    }
  };
  if (durationMs === 0) finish();
  else spinTimer = window.setTimeout(finish, durationMs + 50);
}

onBeforeUnmount(() => {
  if (spinTimer !== undefined) window.clearTimeout(spinTimer);
});
</script>

<template>
  <div class="mx-auto flex w-full max-w-5xl flex-col" :class="isMobile ? 'gap-3' : 'gap-4'">
    <div class="flex items-start gap-2">
      <ChartPie class="mt-0.5 size-4 text-primary" aria-hidden="true" />
      <div>
        <h2 class="m-0 font-semibold" :class="isMobile ? 'text-base' : 'text-sm'">转盘</h2>
        <p
          class="m-0 mt-0.5 text-muted-foreground"
          :class="isMobile ? 'text-[13px] leading-relaxed' : 'text-xs'"
        >
          输入候选项，转盘会等概率抽出一个结果。
        </p>
      </div>
    </div>

    <RandomMobileActionBar v-if="isMobile">
      <template #info>
        <template v-if="spinning">正在转动…</template>
        <template v-else-if="validationError">请先修正下方设置</template>
        <template v-else>剩余 {{ remainingCount }} / {{ draftOptions.length }} 个选项</template>
      </template>
      <Button
        class="!h-10 !px-4"
        size="sm"
        :disabled="spinning || Boolean(validationError)"
        @click="spin"
      >
        <PlayerPlay class="size-3.5" aria-hidden="true" />
        {{ spinning ? "转动中…" : "开始抽取" }}
      </Button>
    </RandomMobileActionBar>

    <div
      class="grid grid-cols-1"
      :class="[isMobile ? 'gap-3' : 'gap-4', 'lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]']"
    >
      <section
        :class="
          isMobile
            ? 'order-2 min-w-0 rounded-2xl border border-border/60 bg-card p-3.5'
            : 'min-w-0 rounded-lg border border-border bg-card p-4'
        "
      >
        <div class="mb-3 flex items-center justify-between gap-2">
          <h3 class="m-0 text-sm font-semibold">转盘选项</h3>
          <span class="text-[11px] text-muted-foreground">
            剩余 {{ remainingCount }} / {{ draftOptions.length }}
          </span>
        </div>
        <Textarea
          v-model="optionsDraft"
          :rows="isMobile ? 4 : 10"
          :disabled="spinning"
          class="ww-control-text"
          aria-label="转盘选项"
          placeholder="每行一个选项"
        />
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Toggle
            :active="randomStore.wheelRemovePicked"
            :disabled="spinning"
            @click="toggleRemovePicked"
          >
            抽中后移出
          </Toggle>
          <Button
            v-if="randomStore.wheelPicked.length"
            variant="outline"
            size="sm"
            :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
            :disabled="spinning"
            @click="restoreOptions"
          >
            <Refresh class="size-3.5" aria-hidden="true" />
            恢复选项
          </Button>
        </div>
        <p class="m-0 mt-2 text-[11px] leading-relaxed text-muted-foreground">
          支持 2–{{ RANDOM_WHEEL_OPTION_LIMIT }} 个选项，每行一个，重复项会自动合并。
        </p>
        <p v-if="validationError" role="alert" class="m-0 mt-2 text-xs text-destructive">
          {{ validationError }}
        </p>
      </section>

      <section
        ref="stageSectionRef"
        :class="
          isMobile
            ? 'order-1 flex min-w-0 scroll-mt-16 flex-col rounded-2xl border border-border/60 bg-card p-3.5'
            : 'flex min-w-0 flex-col rounded-lg border border-border bg-card p-4'
        "
      >
        <div
          class="flex flex-1 items-center justify-center"
          :class="isMobile ? 'mx-auto w-full max-w-[300px] py-1' : 'min-h-64'"
        >
          <RandomWheel :items="displayedItems" :rotation="rotation" :duration-ms="durationMs" />
        </div>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div class="min-h-8 min-w-0 flex-1 text-xs" aria-live="polite">
            <span v-if="spinning" class="inline-flex items-center gap-1.5 text-muted-foreground">
              <Refresh class="size-3.5 animate-spin" aria-hidden="true" />
              正在转动…
            </span>
            <span v-else-if="selected">
              抽中：<strong class="text-sm font-semibold text-primary">{{ selected }}</strong>
              <span class="sr-only">第 {{ resultRevision }} 次结果</span>
            </span>
            <span v-else class="text-muted-foreground">点击按钮，让转盘替你决定。</span>
          </div>
          <Button
            v-if="!isMobile"
            size="sm"
            :disabled="spinning || Boolean(validationError)"
            @click="spin"
          >
            <PlayerPlay class="size-3.5" aria-hidden="true" />
            {{ spinning ? "转动中…" : "开始抽取" }}
          </Button>
        </div>
        <RandomHistory tool="wheel" />
      </section>
    </div>
  </div>
</template>
