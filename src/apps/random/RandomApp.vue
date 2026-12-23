<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { RANDOM_TOOLS } from "./tools";
import { useMobileLayout } from "@/hooks/useMobileLayout";

const route = useRoute();
const isMobile = useMobileLayout();
const navRef = ref<HTMLElement | null>(null);
const scrollerRef = ref<HTMLDivElement | null>(null);

function revealActiveTab() {
  navRef.value?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
}

async function syncToolView() {
  if (scrollerRef.value) scrollerRef.value.scrollTop = 0;
  await nextTick();
  revealActiveTab();
}

watch(() => route.name, syncToolView, { flush: "post" });

onMounted(revealActiveTab);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col bg-background">
    <header
      :class="
        isMobile
          ? 'flex h-[52px] shrink-0 items-center border-b border-border/60 bg-card/95 px-3 backdrop-blur'
          : 'flex h-9 shrink-0 items-stretch border-b border-border bg-card'
      "
    >
      <nav
        ref="navRef"
        aria-label="随机工具"
        :class="
          isMobile
            ? 'flex w-full'
            : 'no-scrollbar flex min-w-0 flex-1 items-stretch overflow-x-auto'
        "
      >
        <div
          :class="
            isMobile
              ? 'ww-segmented mx-auto grid w-full max-w-md grid-cols-4'
              : 'mx-auto flex h-full w-full max-w-xl items-stretch'
          "
        >
          <RouterLink
            v-for="(tool, index) in RANDOM_TOOLS"
            :key="tool.id"
            :to="tool.path"
            :aria-current="route.name === tool.routeName ? 'page' : undefined"
            :class="[
              isMobile
                ? 'ww-segmented-item h-8 min-w-0 gap-1 px-1 text-xs'
                : 'ww-random-tab relative flex min-w-[86px] flex-1 items-center justify-center gap-1.5 px-2 text-xs transition-colors sm:min-w-[112px] sm:px-4',
              !isMobile && route.name === tool.routeName
                ? 'bg-background font-medium text-foreground'
                : '',
              !isMobile && route.name !== tool.routeName
                ? 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                : '',
            ]"
          >
            <span
              v-if="!isMobile && index > 0"
              aria-hidden="true"
              class="pointer-events-none absolute inset-y-2 left-0 w-px bg-border/60"
            />
            <span
              v-if="!isMobile && route.name === tool.routeName"
              aria-hidden="true"
              class="ww-random-tab-indicator absolute inset-x-0 top-0 h-0.5 bg-primary"
            />
            <component
              :is="tool.icon"
              class="shrink-0"
              :class="[
                isMobile ? 'size-3.5' : 'size-3.5',
                route.name === tool.routeName ? 'text-primary' : '',
              ]"
              aria-hidden="true"
            />
            {{ tool.name }}
          </RouterLink>
        </div>
      </nav>
    </header>
    <div
      ref="scrollerRef"
      class="min-h-0 flex-1 overflow-y-auto"
      :class="isMobile ? 'bg-muted/30 px-4 py-3 pb-6' : 'p-3 sm:p-4'"
    >
      <RouterView v-slot="{ Component }">
        <!-- 不要加 v-if：隐式 key 会让 KeepAlive 把不同工具当作同一缓存项 -->
        <KeepAlive>
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </div>
  </div>
</template>
