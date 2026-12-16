import { expect, test, type Page } from "@playwright/test";

async function waitForEditor(page: Page) {
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
}

test.beforeEach(async ({ page }) => {
  await waitForEditor(page);
});

test("CodeMirror 聚焦时 Ctrl+K 仍能打开命令面板", async ({ page }) => {
  const editor = page.locator('[data-ww-editor="left"] .cm-editor');
  await editor.click();

  await page.keyboard.press("ControlOrMeta+K");

  const dialog = page.getByRole("dialog", { name: "命令面板" });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("搜索命令")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("CodeMirror 聚焦时 Ctrl+F 聚焦查找输入框", async ({ page }) => {
  await page.locator('[data-ww-editor="left"] .cm-editor').click();

  await page.keyboard.press("ControlOrMeta+F");

  await expect(page.getByRole("textbox", { name: "查找文本" })).toBeFocused();
});

test("中文输入法组合输入后正确提交", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-content").click();
  const client = await page.context().newCDPSession(page);

  await client.send("Input.imeSetComposition", {
    text: "ni",
    selectionStart: 2,
    selectionEnd: 2,
  });
  await client.send("Input.imeSetComposition", {
    text: "你",
    selectionStart: 1,
    selectionEnd: 1,
  });
  await client.send("Input.insertText", { text: "你" });
  await page.keyboard.insertText("好");

  await expect(left.locator(".cm-content")).toHaveText("你好");
  await client.detach();
});

test("文本文件拖入编辑器后在落点插入", async ({ page }) => {
  await page.evaluate(() => {
    const target = document.querySelector('[data-ww-editor="left"]');
    if (!target) throw new Error("找不到左编辑器");
    const transfer = new DataTransfer();
    transfer.items.add(new File(["拖入的文件内容"], "拖入.txt", { type: "text/plain" }));
    target.dispatchEvent(
      new DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
        dataTransfer: transfer,
      }),
    );
    target.dispatchEvent(
      new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        dataTransfer: transfer,
      }),
    );
  });

  await expect(page.locator('[data-ww-editor="left"] .cm-content')).toContainText("拖入的文件内容");
});

test("剪贴板按钮粘贴到聚焦编辑器", async ({ page }) => {
  await page.locator('[data-ww-editor="left"] .cm-editor').click();
  await page.evaluate(() => navigator.clipboard.writeText("来自系统剪贴板"));

  await page.getByRole("button", { name: "从剪贴板粘贴到聚焦编辑器" }).click();

  await expect(page.locator('[data-ww-editor="left"] .cm-content')).toContainText("来自系统剪贴板");
});

test("系统文件选择器打开后可 Ctrl+S 写回原文件", async ({ page }) => {
  await page.addInitScript(() => {
    const targetWindow = window as Window & { __savedFileText?: string };
    targetWindow.__savedFileText = "";
    const handle = {
      name: "e2e-notes.txt",
      kind: "file",
      async getFile() {
        return new File(["初始内容"], "e2e-notes.txt", { type: "text/plain" });
      },
      async isSameEntry(other: FileSystemHandle) {
        return other.name === "e2e-notes.txt";
      },
      async queryPermission() {
        return "granted" as const;
      },
      async requestPermission() {
        return "granted" as const;
      },
      async createWritable() {
        return {
          async write(value: string) {
            targetWindow.__savedFileText = value;
          },
          async close() {},
          async abort() {},
        };
      },
    } as unknown as FileSystemFileHandle;
    Object.defineProperty(window, "showOpenFilePicker", {
      configurable: true,
      value: async () => [handle],
    });
  });
  await page.reload();
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole("button", { name: "打开文件与最近文件" }).click();
  await page.getByRole("menuitem", { name: "打开文本文件…" }).click();
  const left = page.locator('[data-ww-editor="left"] .cm-content');
  await expect(left).toContainText("初始内容");

  await page.locator('[data-ww-editor="left"] .cm-editor').click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText("写回内容");
  await page.keyboard.press("ControlOrMeta+S");

  await expect(page.getByText("已保存到「e2e-notes.txt」")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => (window as Window & { __savedFileText?: string }).__savedFileText ?? ""),
    )
    .toBe("写回内容");
});

test("CRLF 文档保留换行符且查找与全部替换语义一致", async ({ page }) => {
  await page.addInitScript(() => {
    const targetWindow = window as Window & { __savedCrlfText?: string };
    targetWindow.__savedCrlfText = "";
    const handle = {
      name: "crlf.txt",
      kind: "file",
      async getFile() {
        return new File(["a\r\nb\r\nc"], "crlf.txt", { type: "text/plain" });
      },
      async isSameEntry(other: FileSystemHandle) {
        return other.name === "crlf.txt";
      },
      async queryPermission() {
        return "granted" as const;
      },
      async requestPermission() {
        return "granted" as const;
      },
      async createWritable() {
        return {
          async write(value: string) {
            targetWindow.__savedCrlfText = value;
          },
          async close() {},
          async abort() {},
        };
      },
    } as unknown as FileSystemFileHandle;
    Object.defineProperty(window, "showOpenFilePicker", {
      configurable: true,
      value: async () => [handle],
    });
  });
  await page.reload();
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole("button", { name: "打开文件与最近文件" }).click();
  await page.getByRole("menuitem", { name: "打开文本文件…" }).click();
  const left = page.locator('[data-ww-editor="left"]');
  await expect(left.locator(".cm-line")).toHaveText(["a", "b", "c"]);

  await left.locator(".cm-editor").click();
  await page.keyboard.press("ControlOrMeta+F");
  const findInput = page.getByRole("textbox", { name: "查找文本" });
  await expect(findInput).toBeFocused();
  await page.locator('[data-ww-group="find"] [aria-label="正则表达式"]').click();
  await findInput.fill("a\\nb");
  const count = page.locator('[data-ww-group="find"] [role="status"]');
  await expect(count).toHaveText("1/1");

  await page.getByRole("textbox", { name: "替换为" }).fill("X");
  await page.getByRole("button", { name: "全部替换" }).click();
  await expect(left.locator(".cm-line")).toHaveText(["X", "c"]);
  await expect(count).toHaveText("0");

  await left.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+S");
  await expect
    .poll(() =>
      page.evaluate(() => (window as Window & { __savedCrlfText?: string }).__savedCrlfText ?? ""),
    )
    .toBe("X\r\nc");
});

test("右栏另存为后 Ctrl+S 仍写回右栏", async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as Window & { __savedRightText?: string };
    target.__savedRightText = "";
    const handle = {
      name: "right-save.txt",
      kind: "file",
      async queryPermission() {
        return "granted" as const;
      },
      async requestPermission() {
        return "granted" as const;
      },
      async createWritable() {
        return {
          async write(value: string) {
            target.__savedRightText = value;
          },
          async close() {},
          async abort() {},
        };
      },
    } as unknown as FileSystemFileHandle;
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: async () => handle,
    });
  });
  await page.reload();
  await expect(page.locator('[data-ww-editor="right"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });

  const right = page.locator('[data-ww-editor="right"] .cm-editor');
  await right.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText("右栏原文");
  await page.keyboard.press("ControlOrMeta+Shift+S");
  await expect(page.getByText("已保存到「right-save.txt」")).toBeVisible();

  await right.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText("右栏原文-更新");
  await page.keyboard.press("ControlOrMeta+S");
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { __savedRightText?: string }).__savedRightText ?? "",
      ),
    )
    .toBe("右栏原文-更新");
});

test("刷新后从 IndexedDB/localStorage 恢复最后一次编辑", async ({ page }) => {
  const content = `刷新恢复-${Date.now()}`;
  await page.locator('[data-ww-editor="left"] .cm-editor').click();
  await page.keyboard.insertText(content);
  await expect(
    page.locator('footer [role="status"]').filter({ hasText: "已自动保存" }),
  ).toBeVisible({ timeout: 10_000 });

  const persistedKeys = await page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const request = indexedDB.open("with-work");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const getAll = request.result
            .transaction("state", "readonly")
            .objectStore("state")
            .getAllKeys();
          getAll.onsuccess = () => resolve(getAll.result.map(String));
          getAll.onerror = () => reject(getAll.error);
        };
      }),
  );
  expect(persistedKeys).toContain("ww:workspaces");

  await page.reload();
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator('[data-ww-editor="left"] .cm-content')).toContainText(content);
});

test("内容变化后自动识别语言并应用语法高亮", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("const answer = 42;");

  const keyword = left.locator(".ww-tok-keyword").first();
  await expect(keyword).toHaveText("const", { timeout: 5_000 });
  const colors = await left.evaluate((element) => {
    const keywordElement = element.querySelector<HTMLElement>(".ww-tok-keyword");
    const content = element.querySelector<HTMLElement>(".cm-content");
    return {
      keyword: keywordElement ? getComputedStyle(keywordElement).color : "",
      content: content ? getComputedStyle(content).color : "",
    };
  });
  expect(colors.keyword).not.toBe("");
  expect(colors.keyword).not.toBe(colors.content);
});

test("切换工作区时撤销重做历史互不串写", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("甲");
  await expect(left.locator(".cm-content")).toHaveText("甲");

  await page.getByRole("button", { name: "新建工作区" }).click();
  await expect(left.locator(".cm-content")).toHaveText("");
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("乙");
  await expect(left.locator(".cm-content")).toHaveText("乙");

  await page.getByRole("tab", { name: "工作区 1" }).click();
  await expect(left.locator(".cm-content")).toHaveText("甲");
  await left.locator(".cm-editor").click();
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(left.locator(".cm-content")).toHaveText("");
  await page.keyboard.press("ControlOrMeta+Shift+Z");
  await expect(left.locator(".cm-content")).toHaveText("甲");

  await page.getByRole("tab", { name: "工作区 2" }).click();
  await expect(left.locator(".cm-content")).toHaveText("乙");
  await left.locator(".cm-editor").click();
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(left.locator(".cm-content")).toHaveText("");
});

test("查找高亮、替换当前与全部替换联动真实编辑器", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("alpha beta alpha");

  await page.keyboard.press("ControlOrMeta+F");
  const findInput = page.getByRole("textbox", { name: "查找文本" });
  const replaceInput = page.getByRole("textbox", { name: "替换为" });
  const count = page.locator('[data-ww-group="find"] [role="status"]');
  await expect(findInput).toBeFocused();
  await findInput.fill("alpha");
  await expect(count).toHaveText("1/2");
  await expect(left.locator(".ww-find-current")).toHaveCount(1);
  await expect(left.locator(".ww-find-match")).toHaveCount(1);

  await replaceInput.fill("gamma");
  await page.getByRole("button", { name: "替换当前匹配" }).click();
  await expect(left.locator(".cm-content")).toHaveText("gamma beta alpha");
  await expect(count).toHaveText("1/1");

  await page.getByRole("button", { name: "全部替换" }).click();
  await expect(left.locator(".cm-content")).toHaveText("gamma beta gamma");
  await expect(count).toHaveText("0");
  await expect(left.locator(".ww-find-current")).toHaveCount(0);
  await expect(left.locator(".ww-find-match")).toHaveCount(0);
});

test("对比弹窗使用只读 MergeView 并实时跟随主题", async ({ page }) => {
  const leftEditor = page.locator('[data-ww-editor="left"] .cm-editor');
  const rightEditor = page.locator('[data-ww-editor="right"] .cm-editor');
  await leftEditor.click();
  await page.keyboard.insertText('{"left":true}');
  await rightEditor.click();
  await page.keyboard.insertText("const right = false;");

  await page.getByRole("button", { name: "进入对比模式" }).click();
  const dialog = page.getByRole("dialog", { name: "对比模式" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".cm-mergeView .cm-editor")).toHaveCount(2);
  await expect(dialog.locator(".cm-changedLine").first()).toBeVisible();
  const original = dialog.getByRole("textbox", { name: "原文" });
  const modified = dialog.getByRole("textbox", { name: "修改后" });
  await expect(original).toBeVisible();
  await expect(modified).toBeVisible();
  expect(await original.getAttribute("contenteditable")).toBe("false");
  expect(await modified.getAttribute("contenteditable")).toBe("false");
  await expect(original.locator(".ww-tok-property").first()).toHaveText('"left"');
  await expect(modified.locator(".ww-tok-keyword").first()).toHaveText("const");

  const diffEditor = dialog.locator(".cm-mergeView .cm-editor").first();
  const lightBackground = await diffEditor.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect
    .poll(() => diffEditor.evaluate((element) => getComputedStyle(element).backgroundColor))
    .not.toBe(lightBackground);
  await expect(dialog.locator(".cm-changedLine").first()).toBeVisible();

  await dialog.getByRole("button", { name: "关闭对话框" }).click();
  await expect(dialog).toBeHidden();
});

test("Tab 缩进与自定义快捷键可撤销", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.press("Tab");
  await expect
    .poll(() =>
      page.evaluate(() => document.activeElement?.classList.contains("cm-content") ?? false),
    )
    .toBe(true);
  await page.keyboard.insertText("x");
  await expect(left.locator(".cm-content")).toHaveText("    x");

  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("ControlOrMeta+Shift+U");
  await expect(left.locator(".cm-content")).toHaveText("    X");
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(left.locator(".cm-content")).toHaveText("    x");
});

test("编辑器可访问名称、Esc 临时退出焦点与 Shift+Tab 反缩进", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  const leftTextbox = page.getByRole("textbox", { name: "左侧编辑器" });
  await expect(leftTextbox).toBeVisible();
  await expect(page.getByRole("textbox", { name: "右侧编辑器" })).toBeVisible();

  await leftTextbox.click();
  await page.keyboard.press("Tab");
  await page.keyboard.insertText("x");
  await expect(left.locator(".cm-content")).toHaveText("    x");
  await page.keyboard.press("Shift+Tab");
  await expect(left.locator(".cm-content")).toHaveText("x");

  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await expect
    .poll(() =>
      page.evaluate(() => document.activeElement?.classList.contains("cm-content") ?? false),
    )
    .toBe(false);
});
