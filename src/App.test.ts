import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { NConfigProvider } from "naive-ui";
import { createMemoryHistory } from "vue-router";
import App from "@/App.vue";
import { createWorkbenchRouter } from "@/router";
import { resetStores } from "@/test/resetStores";
import { useWorkspaceStore } from "@/stores/workspace";

// 用轻量 stub 替换真实编辑器组件（异步工厂避免提升时序问题）
vi.mock("@/components/shared/CodeMirrorEditor.vue", async () => {
  const { codeMirrorEditorStub } = await import("@/test/stubs");
  return { default: codeMirrorEditorStub };
});
vi.mock("@/components/shared/DiffEditor.vue", async () => {
  const { diffEditorStub } = await import("@/test/stubs");
  return { default: diffEditorStub };
});

beforeEach(() => {
  resetStores();
});

async function mountApp(path = "/") {
  const router = createWorkbenchRouter(createMemoryHistory());
  await router.push(path);
  await router.isReady();
  const wrapper = mount(App, {
    attachTo: document.body,
    global: { plugins: [router] },
  });
  await flushPromises();
  await nextTick();
  return { wrapper, router };
}

describe("App 整体布局", () => {
  it("渲染导航栏、标题栏、编辑器与暂存区", async () => {
    const { wrapper } = await mountApp();
    await flushPromises();

    expect(wrapper.text()).toContain("一点微小的工作");
    expect(wrapper.text()).toContain("With Work");
    expect(wrapper.text()).toContain("全局暂存区");
    await vi.waitFor(
      () => {
        expect(document.body.querySelectorAll(".code-mirror-editor-stub").length).toBe(2);
      },
      { timeout: 10_000 },
    );
    expect(wrapper.text()).toContain("已自动保存");
    wrapper.unmount();
  }, 15_000);

  it("没有工作区时自动创建一个", async () => {
    const { wrapper } = await mountApp();
    expect(useWorkspaceStore().workspaces.length).toBeGreaterThanOrEqual(1);
    wrapper.unmount();
  });

  it("提供页面主标题和跳到工作区的键盘捷径", async () => {
    const { wrapper } = await mountApp();

    expect(wrapper.get("h1").text()).toBe("一点微小的工作");
    expect(wrapper.get('a[href="#ww-app-main"]').text()).toBe("跳到工作区");
    expect(wrapper.get("main").attributes("id")).toBe("ww-app-main");
    expect(wrapper.get("main").attributes("aria-label")).toBe("文本工作区");
    wrapper.unmount();
  });

  it("点击设置按钮打开设置弹窗", async () => {
    const { wrapper } = await mountApp();
    await wrapper.get('[aria-label="设置"]').trigger("click");
    await nextTick();

    const dialog = document.querySelector(".ww-dialog-content");
    expect(dialog?.textContent).toContain("设置");
    expect(dialog?.textContent).toContain("外观");
    wrapper.unmount();
  });

  it("顶部新建工作区按钮创建第二个工作区", async () => {
    const { wrapper, router } = await mountApp();
    const store = useWorkspaceStore();
    const firstId = store.activeId;
    await wrapper.get('[aria-label="新建工作区"]').trigger("click");
    await flushPromises();
    await nextTick();
    const secondId = store.activeId;

    expect(store.workspaces).toHaveLength(2);
    expect(secondId).not.toBe(firstId);
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${secondId}`);
    wrapper.unmount();
  });

  it("左右复制按钮使用可区分的方向名称", async () => {
    const { wrapper } = await mountApp();

    expect(wrapper.find('[aria-label="复制左编辑器到右编辑器"]').exists()).toBe(true);
    expect(wrapper.find('[aria-label="复制右编辑器到左编辑器"]').exists()).toBe(true);
    expect(wrapper.find('[aria-label="复制到另一侧"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("统一输入、选择和下拉菜单的控件字号与弹层样式", async () => {
    const { wrapper } = await mountApp();

    expect(wrapper.findComponent(NConfigProvider).props("themeOverrides")).toMatchObject({
      Input: {
        fontSizeSmall: "12px",
      },
      Dropdown: {
        fontSizeSmall: "12px",
        optionHeightSmall: "28px",
      },
      Select: {
        peers: {
          InternalSelection: {
            fontSizeSmall: "12px",
          },
          InternalSelectMenu: {
            optionFontSizeSmall: "12px",
            optionHeightSmall: "28px",
          },
        },
      },
      Radio: {
        fontSizeSmall: "12px",
      },
    });
    const overrides = wrapper.findComponent(NConfigProvider).props("themeOverrides") as {
      Dropdown: Record<string, unknown>;
      Select: {
        peers: { InternalSelectMenu: Record<string, unknown> };
      };
    };
    expect(overrides.Dropdown).not.toHaveProperty("borderRadius");
    expect(overrides.Select).not.toHaveProperty("menuBoxShadow");
    expect(overrides.Select.peers.InternalSelectMenu).not.toHaveProperty("borderRadius");
    wrapper.unmount();
  });
});

describe("App 底部状态栏", () => {
  it("显示当前工作区名称，并以非打断式状态播报自动保存", async () => {
    const { wrapper } = await mountApp();
    expect(wrapper.text()).toContain("工作区 1");
    expect(wrapper.text()).toContain("已自动保存");
    const saveStatus = wrapper.get("footer [role='status']");
    expect(saveStatus.attributes("aria-live")).toBe("polite");
    expect(saveStatus.text()).toContain("已自动保存");
    wrapper.unmount();
  });
});

describe("工作台路由", () => {
  it("默认进入文本应用并同步工作区 ID、页面标题与当前应用入口", async () => {
    const { wrapper, router } = await mountApp();
    const workspaceId = useWorkspaceStore().activeId;

    expect(workspaceId).toBeTruthy();
    expect(router.currentRoute.value.name).toBe("text");
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${workspaceId}`);
    expect(document.title).toBe("文本 · 一点微小的工作");
    expect(wrapper.get('a[aria-label="文本"]').attributes("aria-current")).toBe("page");
    wrapper.unmount();
  });

  it("切换到已有工作区时同步 URL，并从 URL 恢复当前工作区", async () => {
    const { wrapper, router } = await mountApp();
    const store = useWorkspaceStore();
    const firstId = store.activeId!;
    const secondId = store.createWorkspace("第二工作区");
    await flushPromises();
    await nextTick();
    expect(router.currentRoute.value.fullPath).toBe(`/editor/${secondId}`);

    await router.push(`/editor/${firstId}`);
    await flushPromises();
    await nextTick();
    expect(store.activeId).toBe(firstId);

    await router.push(`/editor/${secondId}`);
    await flushPromises();
    await nextTick();
    expect(store.activeId).toBe(secondId);
    wrapper.unmount();
  });
});

describe("手机工作台壳层", () => {
  it("窄屏隐藏左侧工作台栏并显示底部应用导航，默认不占位显示紧凑状态栏", async () => {
    const originalMatchMedia = window.matchMedia;
    const listeners = new Set<() => void>();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes("max-width: 767px"),
        media: query,
        onchange: null,
        addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: () => false,
      })),
    });

    try {
      const { wrapper } = await mountApp("/schedule");
      await flushPromises();

      expect(wrapper.find('aside[aria-label="工作台应用与全局工具"]').exists()).toBe(false);
      const mobileNav = wrapper.get('nav[aria-label="工作台应用"]');
      expect(mobileNav.findAll("a[aria-label]")).toHaveLength(3);
      expect(mobileNav.find('button[aria-label="更多"]').exists()).toBe(true);
      expect(mobileNav.text().trim()).toBe("");
      expect(mobileNav.findAll("a, button").every((item) => item.classes().includes("h-16"))).toBe(
        true,
      );
      expect(wrapper.findAll("footer")).toHaveLength(0);
      wrapper.unmount();
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });
});
