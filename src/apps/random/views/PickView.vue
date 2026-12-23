<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Refresh, Trophy } from "@vicons/tabler";
import Badge from "@/components/ui/badge.vue";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import Textarea from "@/components/ui/textarea.vue";
import Toggle from "@/components/ui/toggle.vue";
import RandomHistory from "@/apps/random/components/RandomHistory.vue";
import RandomMobileActionBar from "@/apps/random/components/RandomMobileActionBar.vue";
import { parseIntegerValue, parseUniqueLines, sameStringList } from "@/apps/random/tools";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { pickUnique } from "@/lib/random";
import { RANDOM_LIST_LIMIT } from "@/lib/randomState";
import { useRandomStore } from "@/stores/random";

const randomStore = useRandomStore();
const isMobile = useMobileLayout();
const namesDraft = ref(randomStore.pickNames.join("\n"));
const countDraft = ref(String(randomStore.pickCount));
const current = ref<string[]>([]);
const resultRevision = ref(0);
const resultSectionRef = ref<HTMLElement | null>(null);

watch(namesDraft, (value) => {
  const next = parseUniqueLines(value);
  if (next.length > RANDOM_LIST_LIMIT) return;
  if (!sameStringList(next, randomStore.pickNames)) randomStore.setPickNames(next);
});
watch(countDraft, (value) => {
  const parsed = parseIntegerValue(value);
  if (parsed !== null) randomStore.pickCount = parsed;
});
watch(
  () => randomStore.pickNames,
  (names) => {
    if (!sameStringList(parseUniqueLines(namesDraft.value), names)) {
      namesDraft.value = names.join("\n");
    }
  },
);
watch(
  () => randomStore.pickCount,
  (value) => {
    if (parseIntegerValue(countDraft.value) !== value) countDraft.value = String(value);
  },
);
watch(
  () => randomStore.restoreRevision,
  () => {
    current.value = [];
    resultRevision.value = 0;
  },
);

const countValue = computed(() => parseIntegerValue(countDraft.value));
const draftNames = computed(() => parseUniqueLines(namesDraft.value));
const remaining = computed(() =>
  randomStore.pickRemovePicked
    ? draftNames.value.filter((name) => !randomStore.pickPicked.includes(name))
    : draftNames.value,
);
const drawButtonLabel = computed(() =>
  countValue.value && countValue.value > 1 ? `抽取 ${countValue.value} 位` : "抽取",
);

const validationError = computed(() => {
  if (draftNames.value.length > RANDOM_LIST_LIMIT) {
    return `最多支持 ${RANDOM_LIST_LIMIT} 个候选项，请精简后再抽取。`;
  }
  if (draftNames.value.length === 0) return "请至少输入一个候选项。";
  if (countValue.value === null || countValue.value < 1 || countValue.value > 50) {
    return "抽取数量需为 1–50。";
  }
  if (countValue.value > remaining.value.length) {
    return randomStore.pickRemovePicked
      ? "剩余候选项不足，请减少数量或恢复已抽项。"
      : "抽取数量不能超过候选项总数。";
  }
  return "";
});

function toggleRemovePicked() {
  randomStore.pickRemovePicked = !randomStore.pickRemovePicked;
  if (!randomStore.pickRemovePicked) randomStore.resetPickPicked();
}

function draw() {
  if (validationError.value) return;
  const pool = randomStore.pickRemovePicked ? remaining.value : draftNames.value;
  const winners = pickUnique(pool, countValue.value!);
  current.value = winners;
  resultRevision.value += 1;
  randomStore.markPickPicked(winners);
  randomStore.addHistory(
    "pick",
    winners.length === 1 ? `抽中：${winners[0]}` : `抽中：${winners.join("、")}`,
  );
  if (isMobile.value) {
    void nextTick(() => {
      resultSectionRef.value?.scrollIntoView?.({ block: "nearest", behavior: "auto" });
    });
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-5xl flex-col" :class="isMobile ? 'gap-3' : 'gap-4'">
    <div class="flex items-start gap-2">
      <Trophy class="mt-0.5 size-4 text-primary" aria-hidden="true" />
      <div>
        <h2 class="m-0 font-semibold" :class="isMobile ? 'text-base' : 'text-sm'">抽签</h2>
        <p
          class="m-0 mt-0.5 text-muted-foreground"
          :class="isMobile ? 'text-[13px] leading-relaxed' : 'text-xs'"
        >
          从名单中抽取一个或多个结果，可选抽中后移出。
        </p>
      </div>
    </div>

    <RandomMobileActionBar v-if="isMobile">
      <template #info>
        <template v-if="validationError">请先修正下方设置</template>
        <template v-else>剩余 {{ remaining.length }} / {{ draftNames.length }} 个候选项</template>
      </template>
      <Button class="!h-10 !px-4" size="sm" :disabled="Boolean(validationError)" @click="draw">
        <Trophy class="size-3.5" aria-hidden="true" />
        {{ drawButtonLabel }}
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
        <div class="mb-3 flex items-center justify-between gap-2">
          <h3 class="m-0 text-sm font-semibold">候选项</h3>
          <span class="text-[11px] text-muted-foreground">
            剩余 {{ remaining.length }} / {{ draftNames.length }}
          </span>
        </div>
        <Textarea
          v-model="namesDraft"
          :rows="isMobile ? 4 : 10"
          class="ww-control-text"
          aria-label="候选项名单"
          placeholder="每行一个名称"
        />
        <label class="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
          每次抽取数量
          <Input v-model="countDraft" type="number" class="ww-control-text" />
        </label>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Toggle :active="randomStore.pickRemovePicked" @click="toggleRemovePicked">
            抽中后移出
          </Toggle>
          <Button
            v-if="randomStore.pickPicked.length"
            variant="outline"
            size="sm"
            :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
            @click="randomStore.resetPickPicked()"
          >
            <Refresh class="size-3.5" aria-hidden="true" />
            恢复名单
          </Button>
        </div>
        <p class="m-0 mt-2 text-[11px] leading-relaxed text-muted-foreground">
          每行一个名称，重复项会自动合并；单次抽取不会重复。
        </p>
        <p v-if="validationError" role="alert" class="m-0 mt-2 text-xs text-destructive">
          {{ validationError }}
        </p>
        <div v-if="randomStore.pickPicked.length" class="mt-3 border-t border-border pt-3">
          <p class="m-0 mb-1.5 text-[11px] text-muted-foreground">已抽中</p>
          <div class="flex flex-wrap gap-1.5">
            <Badge
              v-for="name in randomStore.pickPicked"
              :key="name"
              variant="secondary"
              class="max-w-full !whitespace-normal break-words"
            >
              {{ name }}
            </Badge>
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
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="m-0 text-sm font-semibold">抽取结果</h3>
          <Button v-if="!isMobile" size="sm" :disabled="Boolean(validationError)" @click="draw">
            <Trophy class="size-3.5" aria-hidden="true" />
            {{ countValue && countValue > 1 ? `抽取 ${countValue} 位` : "抽取 一位" }}
          </Button>
        </div>
        <div
          class="mt-3 rounded-lg border p-4"
          :class="current.length ? 'border-border bg-background' : 'border-dashed border-border'"
          aria-live="polite"
          role="status"
        >
          <template v-if="current.length">
            <span class="sr-only">第 {{ resultRevision }} 次结果</span>
            <p class="m-0 text-xs text-muted-foreground">本次抽中</p>
            <div class="mt-2 flex flex-wrap gap-2">
              <span
                v-for="name in current"
                :key="name"
                class="max-w-full min-w-0 break-words rounded-md bg-accent px-3 py-2 text-base font-semibold text-accent-foreground"
              >
                {{ name }}
              </span>
            </div>
          </template>
          <p v-else class="m-0 py-2 text-center text-xs text-muted-foreground">
            点击“抽取”后，结果会显示在这里。
          </p>
        </div>
        <RandomHistory tool="pick" />
      </section>
    </div>
  </div>
</template>
