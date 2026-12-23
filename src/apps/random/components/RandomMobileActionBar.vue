<template>
  <div
    data-ww-mobile-action
    class="sticky top-0 z-20 -mx-4 flex min-h-12 shrink-0 items-center gap-3 border-b border-border/60 bg-card/90 px-4 py-1.5 backdrop-blur-md supports-[backdrop-filter]:bg-card/80"
  >
    <p class="m-0 min-w-0 flex-1 break-words text-xs leading-relaxed text-muted-foreground">
      <slot name="info" />
    </p>
    <div class="flex shrink-0 items-center gap-2">
      <slot />
    </div>
  </div>
</template>
