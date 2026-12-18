import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";
import { getTodayKey } from "@/lib/schedule";

/** 当前本地日期 key；跨过午夜后自动刷新，标签页重新可见或获得焦点时校正 */
export function useTodayKey(): Ref<string> {
  const todayKey = ref(getTodayKey());
  let midnightTimer: ReturnType<typeof setTimeout> | null = null;

  function clearMidnightTimer() {
    if (midnightTimer !== null) {
      clearTimeout(midnightTimer);
      midnightTimer = null;
    }
  }

  function scheduleMidnightRefresh() {
    clearMidnightTimer();
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      0,
      50,
    );
    const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
    midnightTimer = setTimeout(refreshToday, delay);
  }

  function refreshToday() {
    todayKey.value = getTodayKey();
    scheduleMidnightRefresh();
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible") refreshToday();
  }

  onMounted(() => {
    refreshToday();
    window.addEventListener("focus", refreshToday);
    document.addEventListener("visibilitychange", onVisibilityChange);
  });

  onBeforeUnmount(() => {
    clearMidnightTimer();
    window.removeEventListener("focus", refreshToday);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  return todayKey;
}
