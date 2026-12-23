import { expect, test, type Page } from "@playwright/test";

async function waitForEditor(page: Page) {
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
}

async function altClickLineOffset(page: Page, offset: number) {
  const point = await page
    .locator('[data-ww-editor="left"] .cm-line')
    .first()
    .evaluate((element, position: number) => {
      const textNode = element.firstChild;
      if (!(textNode instanceof Text)) throw new Error("找不到编辑器文本节点");
      const range = document.createRange();
      range.setStart(textNode, position);
      range.setEnd(textNode, position + 1);
      const rect = range.getBoundingClientRect();
      return { x: rect.left + 0.5, y: rect.top + rect.height / 2 };
    }, offset);
  await page.keyboard.down("Alt");
  await page.mouse.click(point.x, point.y);
  await page.keyboard.up("Alt");
}

test.beforeEach(async ({ page }) => {
  await waitForEditor(page);
});

test("工作区独立 ID 映射到 URL，并支持刷新与前进后退", async ({ page }) => {
  const editor = page.locator('[data-ww-editor="left"] .cm-editor');
  const firstUrl = page.url();
  expect(firstUrl).toMatch(/\/editor\/[0-9a-f]{12}$/);

  await page.getByRole("button", { name: "新建工作区" }).click();
  const secondTab = page.getByRole("tab", { name: "工作区 2" });
  await expect(secondTab).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => page.url()).not.toBe(firstUrl);
  const secondUrl = page.url();
  expect(secondUrl).toMatch(/\/editor\/[0-9a-f]{12}$/);

  await page.reload();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await expect(secondTab).toHaveAttribute("aria-selected", "true");
  expect(page.url()).toBe(secondUrl);

  await page.getByRole("tab", { name: "工作区 1" }).click();
  await expect.poll(() => page.url()).toBe(firstUrl);
  await page.goBack();
  await expect.poll(() => page.url()).toBe(secondUrl);
  await expect(secondTab).toHaveAttribute("aria-selected", "true");

  await page.getByRole("link", { name: "文本" }).click();
  await expect.poll(() => page.url()).toBe(secondUrl);
  await expect(secondTab).toHaveAttribute("aria-selected", "true");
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

test("CodeMirror 聚焦时 Ctrl+Shift+P 仍能打开命令面板", async ({ page }) => {
  const editor = page.locator('[data-ww-editor="left"] .cm-editor');
  await editor.click();
  await page.keyboard.press("ControlOrMeta+Shift+P");

  const dialog = page.getByRole("dialog", { name: "命令面板" });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("搜索命令")).toBeFocused();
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

test("当前行与查找高亮位于选区下层，选区保持可见", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("alpha beta alpha");
  await page.keyboard.press("ControlOrMeta+F");
  await page.getByRole("textbox", { name: "查找文本" }).fill("alpha");
  await expect(left.locator(".ww-find-current")).toHaveCount(1);
  await expect(left.locator(".ww-find-current-ring")).toHaveCount(1);
  await expect(left.locator(".ww-find-match")).toHaveCount(1);

  await left.locator(".cm-editor").click();
  await page.keyboard.press("ControlOrMeta+A");
  await expect(left.locator(".cm-selectionBackground").first()).toBeVisible();
  const layers = await left.locator(".cm-editor").evaluate((element) => {
    const layerZ = (selector: string) => {
      const node = element.querySelector<HTMLElement>(selector);
      return node ? Number(getComputedStyle(node).zIndex) : null;
    };
    const backgroundColor = (selector: string) => {
      const node = element.querySelector<HTMLElement>(selector);
      return node ? getComputedStyle(node).backgroundColor : "";
    };
    const ring = element.querySelector<HTMLElement>(".ww-find-current-ring");
    const lineBox = element.querySelector<HTMLElement>(".cm-line")?.getBoundingClientRect();
    const activeBox = element
      .querySelector<HTMLElement>(".ww-active-line-bg")
      ?.getBoundingClientRect();
    return {
      activeZ: layerZ(".cm-ww-activeLineLayer"),
      findZ: layerZ(".cm-ww-findLayer"),
      selectionZ: layerZ(".cm-selectionLayer"),
      ringZ: layerZ(".cm-ww-findCurrentLayer"),
      selectionBackground: backgroundColor(".cm-selectionBackground"),
      activeBackground: backgroundColor(".ww-active-line-bg"),
      findBackground: backgroundColor(".ww-find-current"),
      ringOutline: ring ? getComputedStyle(ring).outlineWidth : "",
      lineBox: lineBox
        ? { x: lineBox.x, y: lineBox.y, width: lineBox.width, height: lineBox.height }
        : null,
      activeBox: activeBox
        ? { x: activeBox.x, y: activeBox.y, width: activeBox.width, height: activeBox.height }
        : null,
    };
  });

  expect(layers.activeZ).not.toBeNull();
  expect(layers.findZ).not.toBeNull();
  expect(layers.selectionZ).not.toBeNull();
  expect(layers.ringZ).not.toBeNull();
  expect(layers.selectionZ!).toBeGreaterThan(layers.findZ!);
  expect(layers.findZ!).toBeGreaterThan(layers.activeZ!);
  expect(layers.ringZ!).toBeGreaterThan(0);
  expect(layers.selectionBackground).not.toBe("rgba(0, 0, 0, 0)");
  expect(layers.activeBackground).not.toBe("rgba(0, 0, 0, 0)");
  expect(layers.findBackground).not.toBe("rgba(0, 0, 0, 0)");
  expect(layers.ringOutline).toBe("1px");
  expect(layers.activeBox).not.toBeNull();
  expect(layers.lineBox).not.toBeNull();
  expect(Math.abs(layers.activeBox!.x - layers.lineBox!.x)).toBeLessThan(1);
  expect(Math.abs(layers.activeBox!.y - layers.lineBox!.y)).toBeLessThan(1);
  expect(Math.abs(layers.activeBox!.width - layers.lineBox!.width)).toBeLessThan(1);
  expect(Math.abs(layers.activeBox!.height - layers.lineBox!.height)).toBeLessThan(1);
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
  const darkDiffStyles = await diffEditor.evaluate((element) => {
    const gutter = element.querySelector<HTMLElement>(".cm-gutters")!;
    const toRgb = (value: string) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d")!;
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
      return `rgb(${red}, ${green}, ${blue})`;
    };
    return {
      background: toRgb(getComputedStyle(element).backgroundColor),
      foreground: toRgb(getComputedStyle(element).color),
      gutterFontSize: getComputedStyle(gutter).fontSize,
    };
  });
  expect(darkDiffStyles.background).toBe("rgb(30, 30, 30)");
  expect(darkDiffStyles.foreground).toBe("rgb(212, 212, 212)");
  expect(darkDiffStyles.gutterFontSize).toBe("12px");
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

test("Ctrl+D 选择下一处相同文本并支持多光标编辑", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("foo bar foo baz foo");
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("ControlOrMeta+D");
  await page.keyboard.press("ControlOrMeta+D");
  await page.keyboard.insertText("X");

  await expect(left.locator(".cm-content")).toHaveText("X bar X baz foo");
});

test("Ctrl+F2 与 Ctrl+Shift+L 选择当前词和全部相同文本", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("foo bar foo baz foo");
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("ControlOrMeta+F2");
  await page.keyboard.insertText("X");
  await expect(left.locator(".cm-content")).toHaveText("X bar X baz X");

  await page.keyboard.press("ControlOrMeta+Z");
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("ControlOrMeta+D");
  await page.keyboard.press("ControlOrMeta+Shift+L");
  await page.keyboard.insertText("Y");
  await expect(left.locator(".cm-content")).toHaveText("Y bar Y baz Y");
});

test("Ctrl+Shift+Enter 在当前行上方插入空行", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("第一行");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("第二行");
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await page.keyboard.insertText("中间行");

  await expect(left.locator(".cm-line")).toHaveText(["第一行", "中间行", "第二行"]);
});

test("Alt+点击追加多光标并支持多光标编辑", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("foo bar foo");
  await page.keyboard.press("ControlOrMeta+Home");
  await altClickLineOffset(page, 8);
  await page.keyboard.insertText("X");

  await expect(left.locator(".cm-content")).toHaveText("Xfoo bar Xfoo");
});

test("同一行多光标 Ctrl+Shift+Enter 只插入一个空行", async ({ page }) => {
  const left = page.locator('[data-ww-editor="left"]');
  await left.locator(".cm-editor").click();
  await page.keyboard.insertText("abc def");
  await page.keyboard.press("ControlOrMeta+Home");
  await altClickLineOffset(page, 4);
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await page.keyboard.insertText("X");

  await expect(left.locator(".cm-line")).toHaveText(["X", "abc def"]);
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

test("手机端单栏编辑可在左右栏之间切换并保留各自内容", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const leftPane = page.locator('[data-ww-editor="left"]');
  const rightPane = page.locator('[data-ww-editor="right"]');

  await expect(page.getByRole("tab", { name: "左栏" })).toBeVisible();
  await expect(leftPane).toBeVisible();
  await expect(rightPane).toBeHidden();
  await expect(page.locator(".cm-editor")).toHaveCount(2);

  await page.getByRole("textbox", { name: "左侧编辑器" }).click();
  await page.keyboard.insertText("左栏手机内容");
  await expect(leftPane.locator(".cm-content")).toHaveText("左栏手机内容");

  await page.getByRole("tab", { name: "右栏" }).click();
  await expect(rightPane).toBeVisible();
  await expect(leftPane).toBeHidden();
  await expect(page.getByRole("tab", { name: "右栏" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("textbox", { name: "右侧编辑器" }).click();
  await page.keyboard.insertText("右栏手机内容");
  await expect(rightPane.locator(".cm-content")).toHaveText("右栏手机内容");

  await page.getByRole("tab", { name: "左栏" }).click();
  await expect(leftPane).toBeVisible();
  await expect(leftPane.locator(".cm-content")).toHaveText("左栏手机内容");
  await page.getByRole("tab", { name: "右栏" }).click();
  await expect(rightPane.locator(".cm-content")).toHaveText("右栏手机内容");
});

test("手机端可通过查找按钮或 Ctrl+F 打开查找与工具弹窗并聚焦查找框", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  const openFind = page.getByRole("button", { name: "查找", exact: true });
  await expect(openFind).toBeVisible();
  await expect(page.getByLabel("查找文本")).toHaveCount(0);

  await openFind.click();
  const dialog = page.getByRole("dialog", { name: "查找与工具" });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("查找文本")).toBeVisible();
  await expect(page.getByLabel("查找文本")).toBeFocused();
  await expect(dialog.getByRole("button", { name: "替换当前匹配" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "全部替换" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "排序", exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "显示项目" }).click();
  const visibilityMenu = page.getByRole("dialog", { name: "工具栏显示项" });
  await expect(visibilityMenu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(visibilityMenu).toHaveCount(0);
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "完成" }).click();
  await expect(page.getByLabel("查找文本")).toHaveCount(0);

  await page.locator('[data-ww-editor="left"] .cm-content').click();
  await page.keyboard.press("ControlOrMeta+F");
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("查找文本")).toBeVisible();
  await expect(page.getByLabel("查找文本")).toBeFocused();
});

test("手机端底部弹层可拖动把手调整高度", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "查找", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "查找与工具" });
  await expect(dialog).toBeVisible();
  const handle = dialog.getByRole("button", { name: "拖动调整面板高度" });
  await expect(handle).toBeVisible();

  const before = await dialog.boundingBox();
  const handleBox = await handle.boundingBox();
  expect(before).not.toBeNull();
  expect(handleBox).not.toBeNull();
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y - 80, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await dialog.boundingBox())?.height ?? 0)
    .toBeGreaterThan((before?.height ?? 0) + 20);

  const afterExpand = await dialog.boundingBox();
  const handleBoxAgain = await handle.boundingBox();
  await page.mouse.move(
    handleBoxAgain!.x + handleBoxAgain!.width / 2,
    handleBoxAgain!.y + handleBoxAgain!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handleBoxAgain!.x + handleBoxAgain!.width / 2, handleBoxAgain!.y + 160, {
    steps: 5,
  });
  await page.mouse.up();
  await expect
    .poll(async () => (await dialog.boundingBox())?.height ?? 0)
    .toBeLessThan((afterExpand?.height ?? 0) - 40);
});

test("手机端暂存区抽屉限制宽度并正确恢复焦点", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole("button", { name: "展开暂存区" }).click();
  const panel = page.locator("#ww-staging-panel");
  await expect(panel).toBeVisible();
  await expect(page.getByRole("complementary", { name: "全局暂存区" })).toBeVisible();
  const box = await panel.boundingBox();
  expect(box?.x).toBe(0);
  expect(box?.width).toBeGreaterThan(240);
  expect(box?.width).toBeLessThan(390);

  const collapse = page.getByRole("button", { name: "折叠暂存区" });
  await expect(collapse).toBeFocused();
  await collapse.click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: "展开暂存区" })).toBeFocused();
});

test("手机端浮动工具栏停靠在编辑器下方且 320px 无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });

  const toolbar = page.getByRole("toolbar", { name: "悬浮工具栏" });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "撤销" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "重做" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "文本工具" })).toBeVisible();
  const editorBox = await page.locator('[data-ww-editor="left"] .cm-editor').boundingBox();
  const toolbarBox = await toolbar.boundingBox();
  expect(editorBox).not.toBeNull();
  expect(toolbarBox).not.toBeNull();
  expect(toolbarBox!.y).toBeGreaterThanOrEqual(editorBox!.y + editorBox!.height - 2);
  expect(toolbarBox!.y + toolbarBox!.height).toBeLessThanOrEqual(700);

  const viewportOverflow = await page.evaluate(() => {
    const main = document.querySelector<HTMLElement>("#ww-app-main");
    return {
      document: document.documentElement.scrollWidth > window.innerWidth,
      main: main ? main.scrollWidth > main.clientWidth + 1 : false,
    };
  });
  expect(viewportOverflow).toEqual({ document: false, main: false });

  await toolbar.getByRole("button", { name: "文本工具" }).click();
  const toolsDialog = page.getByRole("dialog", { name: "文本工具" });
  await expect(toolsDialog).toBeVisible();
  await expect(toolsDialog).toContainText("行排序 · 升序");
  await expect(toolsDialog).toContainText("转大写");
  await expect(toolsDialog).toContainText("分割为列表");
  await expect(toolsDialog).toContainText("按规则替换");
  await toolsDialog.getByRole("button", { name: "关闭对话框" }).click();
  await expect(toolsDialog).toHaveCount(0);

  await page.getByRole("button", { name: "查找", exact: true }).click();
  await expect(page.getByLabel("查找文本")).toBeVisible();
  const expandedOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(expandedOverflow).toBe(false);
});

test("手机端编辑操作面板集中展示带文字的操作并执行", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const rightPane = page.locator('[data-ww-editor="right"]');

  await page.locator('[data-ww-editor="left"] .cm-content').click();
  await page.keyboard.insertText("左栏手机文本");

  await page.getByRole("button", { name: "操作", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "编辑操作" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("group", { name: "内容" })).toBeVisible();
  await expect(dialog.getByRole("group", { name: "双栏" })).toBeVisible();
  await expect(dialog.getByRole("group", { name: "保存到" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /提取差异/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /对比模式/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "暂存区", exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: /交换左右内容/ }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("tab", { name: "右栏" }).click();
  await expect(rightPane.locator(".cm-content")).toHaveText("左栏手机文本");
});
