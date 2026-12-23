import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

/** 手机竖屏与触控横屏统一使用紧凑布局；平板与桌面保留完整工作台 */
export const MOBILE_LAYOUT_QUERY = "(max-width: 767px), (max-height: 520px) and (pointer: coarse)";

export function useMobileLayout(): Ref<boolean> {
  const isMobile = ref(false);
  let mediaQuery: MediaQueryList | null = null;

  function sync() {
    isMobile.value = mediaQuery?.matches ?? false;
  }

  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    mediaQuery = window.matchMedia(MOBILE_LAYOUT_QUERY);
    isMobile.value = mediaQuery.matches;
  }

  onMounted(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    mediaQuery = window.matchMedia(MOBILE_LAYOUT_QUERY);
    sync();
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", sync);
    } else {
      mediaQuery.addListener?.(sync);
    }
  });

  onBeforeUnmount(() => {
    if (!mediaQuery) return;
    if (typeof mediaQuery.removeEventListener === "function") {
      mediaQuery.removeEventListener("change", sync);
    } else {
      mediaQuery.removeListener?.(sync);
    }
    mediaQuery = null;
  });

  return isMobile;
}
