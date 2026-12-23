<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import { RouterView, useRoute } from "vue-router";
import { NConfigProvider, dateZhCN, darkTheme, lightTheme, zhCN } from "naive-ui";
import ToolsRail from "@/components/shared/ToolsRail.vue";
import StatusBar from "@/components/shared/StatusBar.vue";
import SettingsDialog from "@/components/shared/SettingsDialog.vue";
import ToastViewport from "@/components/shared/ToastViewport.vue";
import PwaUpdatePrompt from "@/components/shared/PwaUpdatePrompt.vue";
import CommandPalette from "@/components/shared/CommandPalette.vue";
import MobileTabBar from "@/components/shared/MobileTabBar.vue";
import { useSettingsStore } from "@/stores/settings";
import { useUiStore } from "@/stores/ui";
import { startMultiTabGuard } from "@/lib/multiTab";
import { createNaiveThemeOverrides } from "@/lib/naiveTheme";
import { initTheme, resolveTheme } from "@/lib/theme";
import { useMobileLayout } from "@/hooks/useMobileLayout";

const uiStore = useUiStore();
const settingsStore = useSettingsStore();
const route = useRoute();
const isMobileLayout = useMobileLayout();
const pwaUpdateEnabled = import.meta.env.PROD;
let stopMultiTabGuard: (() => void) | null = null;

onMounted(() => {
  initTheme(settingsStore.theme);
  stopMultiTabGuard = startMultiTabGuard();
});

onBeforeUnmount(() => {
  stopMultiTabGuard?.();
  stopMultiTabGuard = null;
});

// Naive UI 主题：与自身主题设置联动；主色对齐品牌图标（粉紫）色系
const resolvedTheme = computed(() => resolveTheme(settingsStore.theme));
const naiveTheme = computed(() => (resolvedTheme.value === "dark" ? darkTheme : lightTheme));
const themeOverrides = computed(() => createNaiveThemeOverrides(resolvedTheme.value === "dark"));
const mainLabel = computed(() => route.meta.mainLabel ?? "工作台内容");
</script>

<template>
  <NConfigProvider
    :theme="naiveTheme"
    :theme-overrides="themeOverrides"
    :locale="zhCN"
    :date-locale="dateZhCN"
  >
    <div class="ww-app-shell flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <a
        href="#ww-app-main"
        class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[300] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:text-primary-foreground focus:shadow-lg"
      >
        跳到工作区
      </a>
      <h1 class="sr-only">一点微小的工作</h1>
      <div class="flex min-h-0 flex-1">
        <ToolsRail v-if="!isMobileLayout" />
        <main
          id="ww-app-main"
          :aria-label="mainLabel"
          tabindex="-1"
          class="min-w-0 flex-1 overflow-hidden"
        >
          <RouterView v-slot="{ Component }">
            <!-- 不要加 v-if：隐式 key 会让 KeepAlive 把不同应用当作同一缓存项 -->
            <KeepAlive>
              <component :is="Component" />
            </KeepAlive>
          </RouterView>
        </main>
      </div>
      <template v-if="isMobileLayout">
        <StatusBar compact />
        <MobileTabBar />
      </template>
      <StatusBar v-else />
      <SettingsDialog :open="uiStore.settingsOpen" @update:open="uiStore.setSettingsOpen($event)" />
      <PwaUpdatePrompt :enabled="pwaUpdateEnabled" />
      <ToastViewport />
      <CommandPalette />
    </div>
  </NConfigProvider>
</template>
