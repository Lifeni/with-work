<script setup lang="ts">
import { computed } from "vue";
import { History } from "@vicons/tabler";
import Button from "@/components/ui/button.vue";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import { formatTime } from "@/lib/utils";
import { useRandomStore } from "@/stores/random";
import type { RandomToolId } from "@/types";

const props = defineProps<{ tool: RandomToolId }>();
const randomStore = useRandomStore();
const isMobile = useMobileLayout();
const entries = computed(() =>
  randomStore.history.filter((entry) => entry.tool === props.tool).slice(0, 6),
);
</script>

<template>
  <div class="mt-4 border-t border-border pt-3">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3 class="m-0 flex items-center gap-1.5 text-xs font-medium">
        <History class="size-3.5 text-muted-foreground" aria-hidden="true" />
        最近结果
      </h3>
      <Button
        v-if="entries.length"
        variant="ghost"
        size="sm"
        :class="isMobile ? '!h-8 !px-2.5 text-xs' : ''"
        @click="randomStore.clearHistory(props.tool)"
      >
        清空
      </Button>
    </div>
    <ul v-if="entries.length" class="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="最近结果">
      <li
        v-for="entry in entries"
        :key="entry.id"
        class="flex items-start justify-between gap-3 rounded-lg bg-muted/50 px-2.5 text-xs"
        :class="isMobile ? 'py-2.5' : 'py-1.5'"
      >
        <span class="min-w-0 break-words">{{ entry.summary }}</span>
        <time class="shrink-0 text-[10px] tabular-nums text-muted-foreground">
          {{ formatTime(entry.createdAt) }}
        </time>
      </li>
    </ul>
    <p v-else class="m-0 text-xs text-muted-foreground">还没有结果。</p>
  </div>
</template>
