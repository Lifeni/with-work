<script setup lang="ts">
import { defineAsyncComponent, defineComponent, h, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import StagingPanel from "@/components/shared/StagingPanel.vue";
import TitleBar from "@/components/shared/TitleBar.vue";
import { useWorkspaceStore } from "@/stores/workspace";
import { TEXT_APP_ID, TEXT_ROUTE_NAME } from "./route";

const EditorLoading = defineComponent({
  name: "EditorLoading",
  setup: () => () =>
    h(
      "div",
      { class: "flex h-full items-center justify-center text-xs text-muted-foreground" },
      "正在加载编辑器…",
    ),
});

const EditorView = defineAsyncComponent({
  loader: () => import("@/views/editor/EditorView.vue"),
  loadingComponent: EditorLoading,
  delay: 0,
});

const wsStore = useWorkspaceStore();
const route = useRoute();
const router = useRouter();

watch(
  () => wsStore.workspaces.length,
  (count) => {
    if (count === 0) wsStore.createWorkspace();
  },
  { immediate: true },
);

watch(
  () => route.params.workspaceId,
  (rawWorkspaceId) => {
    const workspaceId = Array.isArray(rawWorkspaceId) ? rawWorkspaceId[0] : rawWorkspaceId;
    if (!workspaceId) return;
    const exists = wsStore.workspaces.some((workspace) => workspace.id === workspaceId);
    if (exists && wsStore.activeId !== workspaceId) wsStore.setActive(workspaceId);
  },
  { immediate: true, flush: "sync" },
);

watch(
  () => wsStore.activeId,
  (workspaceId) => {
    if (!workspaceId || route.meta.appId !== TEXT_APP_ID) return;
    const currentId = route.params.workspaceId;
    if (currentId === workspaceId) return;
    void router.push({ name: TEXT_ROUTE_NAME, params: { workspaceId } });
  },
);
</script>

<template>
  <div class="flex h-full min-h-0 min-w-0 flex-1">
    <StagingPanel />
    <div class="flex min-w-0 flex-1 flex-col">
      <TitleBar />
      <div class="flex min-h-0 flex-1">
        <section
          id="ww-editor-main"
          aria-label="编辑器工作区"
          class="min-w-0 flex-1 overflow-hidden"
        >
          <EditorView />
        </section>
      </div>
    </div>
  </div>
</template>
