import { onUnmounted } from "vue";

export interface PointerResizeOptions {
  onStart?: () => void;
  onMove: (dx: number, dy: number) => void;
  onEnd?: () => void;
}

/** 统一指针拖动生命周期：记录起点、监听窗口移动并在结束/卸载时清理 */
export function usePointerResize(options: PointerResizeOptions) {
  let active = false;
  let startX = 0;
  let startY = 0;

  const handleMove = (event: PointerEvent) => {
    if (!active) return;
    options.onMove(event.clientX - startX, event.clientY - startY);
  };

  const finish = () => {
    if (!active) return;
    active = false;
    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    window.removeEventListener("blur", finish);
    document.body.style.userSelect = "";
    options.onEnd?.();
  };

  function start(event: MouseEvent | PointerEvent) {
    if (active) return;
    active = true;
    startX = event.clientX;
    startY = event.clientY;
    event.preventDefault();
    options.onStart?.();
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
  }

  onUnmounted(finish);
  return { start, isActive: () => active };
}
