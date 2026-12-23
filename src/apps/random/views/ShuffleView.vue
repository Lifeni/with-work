<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ArrowsShuffle, Copy } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import Textarea from "@/components/ui/textarea.vue";
import Toggle from "@/components/ui/toggle.vue";
import RandomHistory from "@/apps/random/components/RandomHistory.vue";
import RandomMobileActionBar from "@/apps/random/components/RandomMobileActionBar.vue";
import { parseIntegerValue, parseLines, sameStringList } from "@/apps/random/tools";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { createGroups, shuffle } from "@/lib/random";
import { RANDOM_LIST_LIMIT } from "@/lib/randomState";
import { useRandomStore } from "@/stores/random";
import { useToastStore } from "@/stores/toast";
import type { RandomGroupMode, RandomShuffleMode } from "@/types";

type ShuffleResult = { mode: "shuffle"; items: string[] } | { mode: "groups"; groups: string[][] };

const randomStore = useRandomStore();
const isMobile = useMobileLayout();
const toast = useToastStore().push;
const itemsDraft = ref(randomStore.shuffleItems.join("\n"));
const groupValueDraft = ref(String(randomStore.shuffleGroupValue));
const result = ref<ShuffleResult | null>(null);
const resultRevision = ref(0);
const resultSectionRef = ref<HTMLElement | null>(null);

watch(itemsDraft, (value) => {
  const next = parseLines(value);
  if (next.length > RANDOM_LIST_LIMIT) return;
  if (!sameStringList(next, randomStore.shuffleItems)) randomStore.setShuffleItems(next);
});
watch(groupValueDraft, (value) => {
  const parsed = parseIntegerValue(value);
  if (parsed !== null && parsed >= 1 && parsed <= 1000) randomStore.shuffleGroupValue = parsed;
});
watch(
  () => randomStore.shuffleItems,
  (items) => {
    if (!sameStringList(parseLines(itemsDraft.value), items)) itemsDraft.value = items.join("\n");
  },
);
watch(
  () => randomStore.shuffleGroupValue,
  (value) => {
    if (parseIntegerValue(groupValueDraft.value) !== value) {
      groupValueDraft.value = String(value);
    }
  },
);
watch(
  () => randomStore.restoreRevision,
  () => {
    result.value = null;
    resultRevision.value = 0;
  },
);

const groupValue = computed(() => parseIntegerValue(groupValueDraft.value));
const draftItems = computed(() => parseLines(itemsDraft.value));
const primaryLabel = computed(() =>
  randomStore.shuffleMode === "shuffle" ? "开始洗牌" : "生成分组",
);

const validationError = computed(() => {
  if (draftItems.value.length > RANDOM_LIST_LIMIT) {
    return `最多支持 ${RANDOM_LIST_LIMIT} 个项目，请精简后再处理。`;
  }
  if (draftItems.value.length === 0) return "请至少输入一项。";
  if (randomStore.shuffleMode !== "groups") return "";
  if (groupValue.value === null || groupValue.value < 1 || groupValue.value > 1000) {
    return "请输入 1–1000 之间的分组参数。";
  }
  if (randomStore.shuffleGroupMode === "count" && groupValue.value > draftItems.value.length) {
    return "分组数不能超过项目数量。";
  }
  return "";
});

function setMode(mode: RandomShuffleMode) {
  if (randomStore.shuffleMode !== mode) result.value = null;
  randomStore.shuffleMode = mode;
}

function setGroupMode(mode: RandomGroupMode) {
  if (randomStore.shuffleGroupMode !== mode) result.value = null;
  randomStore.shuffleGroupMode = mode;
}

function run() {
  if (validationError.value) return;
  const items = draftItems.value;
  if (randomStore.shuffleMode === "shuffle") {
    const shuffled = shuffle(items);
    result.value = { mode: "shuffle", items: shuffled };
    resultRevision.value += 1;
    randomStore.addHistory("shuffle", `洗牌：${shuffled.length} 项`);
    revealResult();
    return;
  }

  const value = groupValue.value!;
  let groups: string[][];
  if (randomStore.shuffleGroupMode === "count") {
    groups = createGroups(items, value);
  } else {
    const size = Math.max(1, value);
    const mixed = shuffle(items);
    groups = [];
    for (let index = 0; index < mixed.length; index += size) {
      groups.push(mixed.slice(index, index + size));
    }
  }
  result.value = { mode: "groups", groups };
  resultRevision.value += 1;
  randomStore.addHistory("shuffle", `分组：${items.length} 项 / ${groups.length} 组`);
  revealResult();
}

function revealResult() {
  if (!isMobile.value) return;
  void nextTick(() => {
    resultSectionRef.value?.scrollIntoView?.({ block: "nearest", behavior: "auto" });
  });
}

const resultText = computed(() => {
  if (!result.value) return "";
  if (result.value.mode === "shuffle") return result.value.items.join("\n");
  return result.value.groups
    .map((group, index) => `第 ${index + 1} 组\n${group.join("\n")}`)
    .join("\n\n");
});

async function copyResult() {
  if (!resultText.value) return;
  try {
    await navigator.clipboard.writeText(resultText.value);
    toast("已复制结果");
  } catch {
    toast("复制失败");
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-5xl flex-col" :class="isMobile ? 'gap-3' : 'gap-4'">
    <div class="flex items-start gap-2">
      <ArrowsShuffle class="mt-0.5 size-4 text-primary" aria-hidden="true" />
      <div>
        <h2 class="m-0 font-semibold" :class="isMobile ? 'text-base' : 'text-sm'">洗牌</h2>
        <p
          class="m-0 mt-0.5 text-muted-foreground"
          :class="isMobile ? 'text-[13px] leading-relaxed' : 'text-xs'"
        >
          随机打乱顺序，或把列表均衡分成若干组。
        </p>
      </div>
    </div>

    <RandomMobileActionBar v-if="isMobile">
      <template #info>
        <template v-if="validationError">请先修正下方设置</template>
        <template v-else>
          {{ draftItems.length }} 项 ·
          {{ randomStore.shuffleMode === "shuffle" ? "打乱顺序" : "均衡分组" }}
        </template>
      </template>
      <Button class="!h-10 !px-4" size="sm" :disabled="Boolean(validationError)" @click="run">
        <ArrowsShuffle class="size-3.5" aria-hidden="true" />
        {{ primaryLabel }}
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
          <h3 class="m-0 text-sm font-semibold">项目列表</h3>
          <span class="text-[11px] text-muted-foreground"> 共 {{ draftItems.length }} 项 </span>
        </div>
        <Textarea
          v-model="itemsDraft"
          :rows="isMobile ? 4 : 10"
          class="ww-control-text"
          aria-label="项目列表"
          placeholder="每行一个项目"
        />
        <div
          class="mt-3 flex flex-wrap"
          :class="isMobile ? 'gap-2' : 'gap-1.5'"
          role="group"
          aria-label="处理方式"
        >
          <Toggle :active="randomStore.shuffleMode === 'shuffle'" @click="setMode('shuffle')">
            打乱顺序
          </Toggle>
          <Toggle :active="randomStore.shuffleMode === 'groups'" @click="setMode('groups')">
            均衡分组
          </Toggle>
        </div>
        <div v-if="randomStore.shuffleMode === 'groups'" class="mt-3">
          <div
            class="flex flex-wrap"
            :class="isMobile ? 'gap-2' : 'gap-1.5'"
            role="group"
            aria-label="分组依据"
          >
            <Toggle
              :active="randomStore.shuffleGroupMode === 'count'"
              @click="setGroupMode('count')"
            >
              按组数
            </Toggle>
            <Toggle :active="randomStore.shuffleGroupMode === 'size'" @click="setGroupMode('size')">
              按人数
            </Toggle>
          </div>
          <label class="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
            {{ randomStore.shuffleGroupMode === "count" ? "分成几组" : "每组人数" }}
            <Input v-model="groupValueDraft" type="number" class="ww-control-text" />
          </label>
        </div>
        <p class="m-0 mt-2 text-[11px] leading-relaxed text-muted-foreground">
          每行一个项目；按组数分组时各组人数相差不超过 1，按人数分组时末组可能较少。
        </p>
        <p v-if="validationError" role="alert" class="m-0 mt-2 text-xs text-destructive">
          {{ validationError }}
        </p>
        <Button
          v-if="!isMobile"
          class="!mt-4 !w-full"
          size="sm"
          :disabled="Boolean(validationError)"
          @click="run"
        >
          <ArrowsShuffle class="size-3.5" aria-hidden="true" />
          {{ primaryLabel }}
        </Button>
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
          <h3 class="m-0 text-sm font-semibold">处理结果</h3>
          <Button
            v-if="result"
            variant="outline"
            size="sm"
            :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
            @click="copyResult"
          >
            <Copy class="size-3.5" aria-hidden="true" />
            复制
          </Button>
        </div>

        <div class="mt-3" aria-live="polite" role="status">
          <span v-if="result" class="sr-only">第 {{ resultRevision }} 次结果</span>
          <ol
            v-if="result?.mode === 'shuffle'"
            class="m-0 grid grid-cols-1 list-none gap-1.5 p-0 sm:grid-cols-2"
          >
            <li
              v-for="(item, index) in result.items"
              :key="`${item}-${index}`"
              class="flex min-w-0 items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <span class="w-5 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                {{ index + 1 }}
              </span>
              <span class="min-w-0 break-words">{{ item }}</span>
            </li>
          </ol>
          <div v-if="result?.mode === 'groups'" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <section
              v-for="(group, index) in result.groups"
              :key="index"
              class="min-w-0 rounded-lg border border-border bg-background p-3"
            >
              <h4 class="m-0 mb-2 flex items-center justify-between gap-2 text-xs font-semibold">
                第 {{ index + 1 }} 组
                <span class="text-[11px] font-normal text-muted-foreground"
                  >{{ group.length }} 项</span
                >
              </h4>
              <ul class="m-0 flex list-none flex-col gap-1 p-0 text-xs">
                <li
                  v-for="(item, itemIndex) in group"
                  :key="`${item}-${itemIndex}`"
                  class="break-words"
                >
                  {{ item }}
                </li>
              </ul>
            </section>
          </div>
          <p
            v-if="!result"
            class="m-0 rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground"
          >
            点击按钮后，结果会显示在这里。
          </p>
        </div>
        <RandomHistory tool="shuffle" />
      </section>
    </div>
  </div>
</template>
