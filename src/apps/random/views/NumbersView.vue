<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Coin, Copy, Dice, ListNumbers } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import Toggle from "@/components/ui/toggle.vue";
import RandomHistory from "@/apps/random/components/RandomHistory.vue";
import RandomMobileActionBar from "@/apps/random/components/RandomMobileActionBar.vue";
import { parseIntegerValue } from "@/apps/random/tools";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { randomInt, uniqueRandomInts } from "@/lib/random";
import { useRandomStore } from "@/stores/random";
import { useToastStore } from "@/stores/toast";
import type { RandomNumberSort } from "@/types";

const randomStore = useRandomStore();
const isMobile = useMobileLayout();
const toast = useToastStore().push;
const minDraft = ref(String(randomStore.numberMin));
const maxDraft = ref(String(randomStore.numberMax));
const countDraft = ref(String(randomStore.numberCount));
const result = ref<string[]>([]);
const resultKind = ref("生成结果");
const resultRevision = ref(0);
const actionError = ref("");
const resultSectionRef = ref<HTMLElement | null>(null);

const minValue = computed(() => parseIntegerValue(minDraft.value));
const maxValue = computed(() => parseIntegerValue(maxDraft.value));
const countValue = computed(() => parseIntegerValue(countDraft.value));

watch(minDraft, (value) => {
  actionError.value = "";
  const parsed = parseIntegerValue(value);
  if (parsed !== null) randomStore.numberMin = parsed;
});
watch(maxDraft, (value) => {
  actionError.value = "";
  const parsed = parseIntegerValue(value);
  if (parsed !== null) randomStore.numberMax = parsed;
});
watch(countDraft, (value) => {
  actionError.value = "";
  const parsed = parseIntegerValue(value);
  if (parsed !== null) randomStore.numberCount = parsed;
});
watch(
  () => randomStore.numberMin,
  (value) => {
    if (parseIntegerValue(minDraft.value) !== value) minDraft.value = String(value);
  },
);
watch(
  () => randomStore.numberMax,
  (value) => {
    if (parseIntegerValue(maxDraft.value) !== value) maxDraft.value = String(value);
  },
);
watch(
  () => randomStore.numberCount,
  (value) => {
    if (parseIntegerValue(countDraft.value) !== value) countDraft.value = String(value);
  },
);
watch(
  () => randomStore.restoreRevision,
  () => {
    result.value = [];
    resultKind.value = "生成结果";
    resultRevision.value = 0;
    actionError.value = "";
  },
);

const validationError = computed(() => {
  if (minValue.value === null || maxValue.value === null) return "请输入完整的安全整数范围。";
  if (maxValue.value < minValue.value) return "最大值不能小于最小值。";
  if (countValue.value === null || countValue.value < 1 || countValue.value > 50) {
    return "生成数量需为 1–50。";
  }
  const span = maxValue.value - minValue.value + 1;
  if (!Number.isSafeInteger(span)) return "范围过大，请缩小范围。";
  if (randomStore.numberUnique && span < countValue.value) {
    return "不重复模式的数量不能超过范围内整数个数。";
  }
  return "";
});

const displayError = computed(() => validationError.value || actionError.value);

function setSort(sort: RandomNumberSort) {
  randomStore.numberSort = sort;
}

function summarizeNumbers(values: number[], prefix = ""): string {
  const shown = values.slice(0, 8).join("、");
  return `${prefix}${shown}${values.length > 8 ? ` 等 ${values.length} 个` : ""}`;
}

function revealResult() {
  if (!isMobile.value) return;
  void nextTick(() => {
    resultSectionRef.value?.scrollIntoView?.({ block: "nearest", behavior: "auto" });
  });
}

function generate() {
  if (validationError.value || minValue.value === null || maxValue.value === null) return;
  const count = countValue.value!;
  try {
    const values = randomStore.numberUnique
      ? uniqueRandomInts(minValue.value, maxValue.value, count)
      : Array.from({ length: count }, () => randomInt(minValue.value!, maxValue.value!));
    if (randomStore.numberSort === "asc") values.sort((a, b) => a - b);
    if (randomStore.numberSort === "desc") values.sort((a, b) => b - a);
    result.value = values.map(String);
    resultKind.value = `数字 · ${values.length} 个`;
    resultRevision.value += 1;
    randomStore.addHistory("numbers", summarizeNumbers(values, "生成："));
    revealResult();
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : "生成失败";
  }
}

function rollDice(sides: number) {
  actionError.value = "";
  const value = randomInt(1, sides);
  result.value = [String(value)];
  resultKind.value = `D${sides}`;
  resultRevision.value += 1;
  randomStore.addHistory("numbers", `D${sides}：${value}`);
  revealResult();
}

function flipCoin() {
  actionError.value = "";
  const value = randomInt(0, 1) === 0 ? "正面" : "反面";
  result.value = [value];
  resultKind.value = "硬币";
  resultRevision.value += 1;
  randomStore.addHistory("numbers", `硬币：${value}`);
  revealResult();
}

async function copyResult() {
  if (result.value.length === 0) return;
  try {
    await navigator.clipboard.writeText(result.value.join("、"));
    toast("已复制结果");
  } catch {
    toast("复制失败");
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-5xl flex-col" :class="isMobile ? 'gap-3' : 'gap-4'">
    <div class="flex items-start gap-2">
      <ListNumbers class="mt-0.5 size-4 text-primary" aria-hidden="true" />
      <div>
        <h2 class="m-0 font-semibold" :class="isMobile ? 'text-base' : 'text-sm'">数字</h2>
        <p
          class="m-0 mt-0.5 text-muted-foreground"
          :class="isMobile ? 'text-[13px] leading-relaxed' : 'text-xs'"
        >
          生成指定范围的随机整数，也可以快捷掷骰子或抛硬币。
        </p>
      </div>
    </div>

    <RandomMobileActionBar v-if="isMobile">
      <template #info>
        <template v-if="displayError">请先修正下方设置</template>
        <template v-else-if="result.length">{{ resultKind }}</template>
        <template v-else
          >范围 {{ minDraft || "？" }}–{{ maxDraft || "？" }} · {{ countDraft }} 个</template
        >
      </template>
      <Button class="!h-10 !px-4" size="sm" :disabled="Boolean(validationError)" @click="generate">
        <Dice class="size-3.5" aria-hidden="true" />
        生成随机数字
      </Button>
    </RandomMobileActionBar>

    <div
      class="grid grid-cols-1"
      :class="[isMobile ? 'gap-3' : 'gap-4', 'lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]']"
    >
      <section
        :class="
          isMobile
            ? 'min-w-0 rounded-2xl border border-border/60 bg-card p-3.5'
            : 'min-w-0 rounded-lg border border-border bg-card p-4'
        "
      >
        <h3 class="m-0 mb-3 text-sm font-semibold">生成设置</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="flex flex-col gap-1 text-xs text-muted-foreground">
            最小值
            <Input v-model="minDraft" type="number" class="ww-control-text" />
          </label>
          <label class="flex flex-col gap-1 text-xs text-muted-foreground">
            最大值
            <Input v-model="maxDraft" type="number" class="ww-control-text" />
          </label>
        </div>
        <label class="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
          生成数量
          <Input v-model="countDraft" type="number" class="ww-control-text" />
        </label>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <Toggle
            :active="randomStore.numberUnique"
            @click="randomStore.numberUnique = !randomStore.numberUnique"
          >
            不重复
          </Toggle>
          <div role="group" aria-label="结果排序" class="flex flex-wrap gap-1">
            <Toggle :active="randomStore.numberSort === 'none'" @click="setSort('none')">
              原始
            </Toggle>
            <Toggle :active="randomStore.numberSort === 'asc'" @click="setSort('asc')">
              升序
            </Toggle>
            <Toggle :active="randomStore.numberSort === 'desc'" @click="setSort('desc')">
              降序
            </Toggle>
          </div>
        </div>
        <p v-if="displayError" role="alert" class="m-0 mt-3 text-xs text-destructive">
          {{ displayError }}
        </p>
        <Button
          v-if="!isMobile"
          class="!mt-4 !w-full"
          size="sm"
          :disabled="Boolean(validationError)"
          @click="generate"
        >
          <Dice class="size-3.5" aria-hidden="true" />
          生成随机数字
        </Button>

        <div class="mt-4 border-t border-border pt-3">
          <h4 class="m-0 mb-2 text-xs font-medium">快捷骰子</h4>
          <div class="flex flex-wrap" :class="isMobile ? 'gap-2' : 'gap-1.5'">
            <Button
              v-for="sides in [4, 6, 8, 10, 12, 20, 100]"
              :key="sides"
              variant="outline"
              size="sm"
              :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
              @click="rollDice(sides)"
            >
              D{{ sides }}
            </Button>
            <Button
              variant="outline"
              size="sm"
              :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
              @click="flipCoin"
            >
              <Coin class="size-3.5" aria-hidden="true" />
              硬币
            </Button>
          </div>
        </div>
      </section>

      <section
        ref="resultSectionRef"
        :class="
          isMobile
            ? 'min-w-0 scroll-mt-16 rounded-2xl border border-border/60 bg-card p-3.5'
            : 'min-w-0 rounded-lg border border-border bg-card p-4'
        "
      >
        <div class="flex items-center justify-between gap-2">
          <h3 class="m-0 text-sm font-semibold">生成结果</h3>
          <Button
            v-if="result.length"
            variant="outline"
            size="sm"
            :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
            @click="copyResult"
          >
            <Copy class="size-3.5" aria-hidden="true" />
            复制
          </Button>
        </div>
        <div
          class="mt-3 rounded-lg border p-4"
          :class="result.length ? 'border-border bg-background' : 'border-dashed border-border'"
          aria-live="polite"
          role="status"
        >
          <template v-if="result.length">
            <span class="sr-only">第 {{ resultRevision }} 次结果</span>
            <p class="m-0 text-xs text-muted-foreground">{{ resultKind }}</p>
            <div class="mt-2 flex flex-wrap gap-2">
              <span
                v-for="(item, index) in result"
                :key="`${item}-${index}`"
                class="min-w-12 rounded-md border border-border bg-card px-3 py-2 text-center text-lg font-semibold tabular-nums"
              >
                {{ item }}
              </span>
            </div>
          </template>
          <p v-else class="m-0 py-2 text-center text-xs text-muted-foreground">
            结果会显示在这里。
          </p>
        </div>
        <RandomHistory tool="numbers" />
      </section>
    </div>
  </div>
</template>
