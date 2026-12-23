import { expect, test, type Page } from "@playwright/test";

async function editorContrastFailures(page: Page) {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const read = (name: string) => root.getPropertyValue(name).trim();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const paint = (color: string, background?: string) => {
      context.clearRect(0, 0, 1, 1);
      if (background) {
        context.fillStyle = background;
        context.fillRect(0, 0, 1, 1);
      }
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    };
    const rgb = (color: string, background?: string) => paint(color, background).slice(0, 3);
    const luminance = ([red, green, blue]: number[]) => {
      const channels = [red, green, blue].map((value) => {
        const normalized = value / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const contrast = (first: number[], second: number[]) => {
      const lighter = Math.max(luminance(first), luminance(second));
      const darker = Math.min(luminance(first), luminance(second));
      return (lighter + 0.05) / (darker + 0.05);
    };
    const failures: Array<{ state: string; token: string; ratio: number }> = [];
    const base = read("--editor-background");
    const states = [
      ["普通", "--editor-background"],
      ["当前行", "--editor-active-line"],
      ["选区", "--editor-selection"],
      ["查找匹配", "--find-match"],
      ["当前匹配", "--find-current"],
    ] as const;
    const tokens = [
      ["正文", "--editor-foreground"],
      ["keyword", "--syntax-keyword"],
      ["string", "--syntax-string"],
      ["literal", "--syntax-literal"],
      ["comment", "--syntax-comment"],
      ["function", "--syntax-function"],
      ["type", "--syntax-type"],
      ["property", "--syntax-property"],
      ["tag", "--syntax-tag"],
      ["heading", "--syntax-heading"],
      ["link", "--syntax-link"],
      ["punctuation", "--syntax-punctuation"],
    ] as const;

    for (const [state, backgroundVariable] of states) {
      const backgroundValue = read(backgroundVariable);
      if (!backgroundValue) {
        failures.push({ state, token: backgroundVariable, ratio: 0 });
        continue;
      }
      const background = rgb(backgroundValue, base);
      for (const [token, tokenVariable] of tokens) {
        const tokenValue = read(tokenVariable);
        if (!tokenValue) {
          failures.push({ state, token: tokenVariable, ratio: 0 });
          continue;
        }
        const ratio = contrast(rgb(tokenValue, backgroundValue), background);
        if (ratio < 4.5) failures.push({ state, token, ratio: Number(ratio.toFixed(2)) });
      }
    }
    return failures;
  });
}

async function openSettings(page: Page) {
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
  const mobileMore = page.locator('.ww-mobile-tabbar button[aria-label="更多"]');
  if (await mobileMore.isVisible()) {
    await mobileMore.click();
    const moreDialog = page.getByRole("dialog", { name: "更多" });
    await moreDialog.getByRole("button", { name: "设置", exact: true }).click();
    await expect(moreDialog).toHaveCount(0);
  } else {
    await page.getByRole("button", { name: "设置" }).click();
  }
  const dialog = page.getByRole("dialog", { name: "设置" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("桌面顶部工具栏上下左右间距与控件高度一致", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });

  const metrics = await page.evaluate(() => {
    const toolbar = document.querySelector<HTMLElement>("[data-ww-toolbar]");
    const card = toolbar?.parentElement?.parentElement;
    const readPadding = (element: HTMLElement | null) => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(
        (value) => Number.parseFloat(value),
      );
    };
    return {
      cardPadding: readPadding(card ?? null),
      toolbarPadding: readPadding(toolbar),
      childHeights: toolbar
        ? Array.from(toolbar.children).map((child) =>
            Number.parseFloat(getComputedStyle(child).height),
          )
        : [],
    };
  });

  expect(metrics.cardPadding).toEqual([6, 6, 6, 6]);
  expect(metrics.toolbarPadding).toEqual([0, 0, 0, 0]);
  expect(new Set(metrics.childHeights)).toEqual(new Set([28]));
});

test("设置页窄屏全屏展示、按钮间距一致且无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  const dialog = await openSettings(page);
  await expect(dialog.locator(".ww-theme-switch")).toHaveCSS("border-radius", "12px");
  await expect(dialog.locator(".ww-theme-switch .n-radio-button").first()).toHaveCSS(
    "border-top-left-radius",
    "12px",
  );

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBe(0);
  expect(box!.width).toBe(600);
  expect(box!.height).toBe(800);

  const exportButton = page.getByRole("button", { name: "导出全部备份" });
  await expect(exportButton).toBeVisible();
  await expect(exportButton).toHaveCSS("height", "40px");
  await expect(exportButton.locator(".n-button__content")).toHaveCSS("gap", "6px");

  await page.getByText("深色", { exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(exportButton.locator(".n-button__content")).toHaveCSS("gap", "6px");

  await page.getByRole("button", { name: "检查更新" }).click();
  const toast = page.locator(".ww-toast").last();
  await expect(toast).toBeVisible();
  expect(
    await toast.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const topmost = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      return topmost === element || element.contains(topmost);
    }),
  ).toBe(true);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("设置页在 360px 下卡片内容不会被横向裁切", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const dialog = await openSettings(page);

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBe(0);
  expect(box!.width).toBe(360);

  const widths = await dialog.evaluate((element) => {
    const settings = element.querySelector<HTMLElement>(".ww-settings-actions");
    return {
      dialog: {
        client: element.clientWidth,
        scroll: element.scrollWidth,
      },
      settings: settings
        ? {
            client: settings.clientWidth,
            scroll: settings.scrollWidth,
          }
        : null,
    };
  });

  expect(widths.dialog.scroll).toBeLessThanOrEqual(widths.dialog.client + 1);
  expect(widths.settings).not.toBeNull();
  expect(widths.settings!.scroll).toBeLessThanOrEqual(widths.settings!.client + 1);
});

test("默认主题跟随系统彩色方案实时切换", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const editor = page.locator('[data-ww-editor="left"] .cm-editor');
  await expect(editor).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("html")).toHaveClass(/dark/);
  const darkStyles = await editor.evaluate((element) => {
    const gutter = element.querySelector<HTMLElement>(".cm-gutters")!;
    const content = element.querySelector<HTMLElement>(".cm-content")!;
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
      gutterBorderWidth: getComputedStyle(gutter).borderRightWidth,
      contentFontSize: getComputedStyle(content).fontSize,
    };
  });
  expect(darkStyles.background).toBe("rgb(30, 30, 30)");
  expect(darkStyles.foreground).toBe("rgb(212, 212, 212)");
  expect(darkStyles.gutterFontSize).toBe("12px");
  expect(darkStyles.gutterBorderWidth).toBe("0px");
  expect(darkStyles.contentFontSize).toBe("14px");
  expect(await editorContrastFailures(page)).toEqual([]);

  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect
    .poll(() =>
      editor.evaluate((element) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d")!;
        context.fillStyle = getComputedStyle(element).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
        return `rgb(${red}, ${green}, ${blue})`;
      }),
    )
    .toBe("rgb(255, 255, 255)");
  await expect.poll(() => editorContrastFailures(page)).toEqual([]);
});

test("编辑器行号字号随正文缩放且不超过正文", async ({ page }) => {
  await openSettings(page);
  const input = page.getByLabel("编辑器字号");
  const cases: Array<[number, number]> = [
    [10, 10],
    [11, 10],
    [12, 10],
    [13, 11],
    [14, 12],
    [24, 20],
  ];

  for (const [fontSize, gutterFontSize] of cases) {
    await input.fill(String(fontSize));
    await input.press("Tab");
    await expect
      .poll(() =>
        page.locator('[data-ww-editor="left"] .cm-editor').evaluate((element) => ({
          content: getComputedStyle(element).fontSize,
          gutter: getComputedStyle(element.querySelector<HTMLElement>(".cm-gutters")!).fontSize,
        })),
      )
      .toEqual({ content: `${fontSize}px`, gutter: `${gutterFontSize}px` });
  }
});

test("320px 窄屏打开暂存区不产生横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole("button", { name: "展开暂存区" }).click();
  const panel = page.locator("#ww-staging-panel");
  await expect(panel).toBeVisible();

  const metrics = await panel.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      viewport: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    };
  });
  expect(metrics.left).toBeGreaterThanOrEqual(0);
  expect(metrics.right).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.width).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewport);
});

test.describe("触屏模式", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("触屏点击编辑器后可正常输入", async ({ page }) => {
    await page.goto("/");
    const left = page.locator('[data-ww-editor="left"]');
    await expect(left.locator(".cm-editor")).toBeVisible({ timeout: 20_000 });

    await left.locator(".cm-content").tap();
    await page.keyboard.insertText("触屏输入");

    await expect(left.locator(".cm-content")).toContainText("触屏输入");
    expect(
      await page.evaluate(() => document.activeElement?.classList.contains("cm-content") ?? false),
    ).toBe(true);
  });
});
