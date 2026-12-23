import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import MobileTabBar from "@/components/shared/MobileTabBar.vue";
import { resetStores } from "@/test/resetStores";
import { useUiStore } from "@/stores/ui";

async function mountBar(path = "/schedule") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/editor", component: { template: "<div />" }, meta: { appId: "text" } },
      { path: "/random", component: { template: "<div />" }, meta: { appId: "random" } },
      { path: "/schedule", component: { template: "<div />" }, meta: { appId: "schedule" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(MobileTabBar, {
    attachTo: document.body,
    global: { plugins: [router] },
  });
  return { wrapper, router };
}

beforeEach(() => {
  resetStores();
});

describe("MobileTabBar", () => {
  it("展示三个应用入口并标记当前应用", async () => {
    const { wrapper } = await mountBar("/schedule");

    expect(wrapper.findAll("a[aria-label]")).toHaveLength(3);
    const active = wrapper.get('a[aria-label="日程"]');
    expect(active.attributes("aria-current")).toBe("page");
    expect(wrapper.get('button[aria-label="更多"]').attributes("aria-haspopup")).toBe("dialog");
    expect(wrapper.get("nav").text().trim()).toBe("");
    wrapper.unmount();
  });

  it("更多面板按当前应用提供操作并可打开设置", async () => {
    const { wrapper } = await mountBar("/schedule");
    await wrapper.get('button[aria-label="更多"]').trigger("click");
    await flushPromises();
    await nextTick();

    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="更多"]');
    expect(dialog?.textContent).toContain("命令面板");
    expect(dialog?.textContent).toContain("导出全部备份");
    expect(dialog?.textContent).not.toContain("打开文本文件");
    expect(dialog?.textContent).not.toContain("导出当前工作区");

    const settingsButton = [...dialog!.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "设置",
    );
    settingsButton!.click();
    await flushPromises();
    await vi.waitFor(() => expect(useUiStore().settingsOpen).toBe(true), { timeout: 1000 });
    wrapper.unmount();
  });

  it("文本应用的更多面板提供打开文件与工作区导出", async () => {
    const { wrapper } = await mountBar("/editor");
    await wrapper.get('button[aria-label="更多"]').trigger("click");
    await flushPromises();

    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="更多"]');
    expect(dialog?.textContent).toContain("打开文本文件");
    expect(dialog?.textContent).toContain("导出当前工作区");
    wrapper.unmount();
  });
});
