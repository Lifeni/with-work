<script setup lang="ts">
import { useToastStore } from "@/stores/toast";

const toastStore = useToastStore();
</script>

<template>
  <div
    role="status"
    aria-live="polite"
    aria-atomic="false"
    class="ww-toast-viewport pointer-events-none fixed right-3 bottom-32 z-[2100] flex max-w-[min(420px,calc(100vw-24px))] flex-col items-end gap-2"
  >
    <div
      v-for="t in toastStore.toasts"
      :key="t.id"
      class="ww-toast pointer-events-auto rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground shadow-lg"
    >
      {{ t.message }}
    </div>
  </div>
</template>
