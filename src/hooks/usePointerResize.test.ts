import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { usePointerResize } from "./usePointerResize";

describe("usePointerResize", () => {
  it("传递相对位移，并在 pointerup/blur 后停止监听", async () => {
    const onStart = vi.fn();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const wrapper = mount(
      defineComponent({
        setup() {
          const resize = usePointerResize({ onStart, onMove, onEnd });
          return () => h("div", { class: "handle", onPointerdown: resize.start });
        },
      }),
    );
    const handle = wrapper.get(".handle").element;

    handle.dispatchEvent(
      new MouseEvent("pointerdown", { clientX: 10, clientY: 20, bubbles: true }),
    );
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 35, clientY: 55 }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenLastCalledWith(25, 35);

    window.dispatchEvent(new MouseEvent("pointerup"));
    expect(onEnd).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 80, clientY: 90 }));
    expect(onMove).toHaveBeenCalledTimes(1);

    handle.dispatchEvent(new MouseEvent("pointerdown", { clientX: 5, clientY: 5, bubbles: true }));
    window.dispatchEvent(new Event("blur"));
    expect(onEnd).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });
});
