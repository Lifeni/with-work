import { expect, test, type Page } from "@playwright/test";

async function openSettings(page: Page) {
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "设置" }).click();
  const dialog = page.getByRole("dialog", { name: "设置" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("设置页窄屏保留边距、按钮间距一致且无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  const dialog = await openSettings(page);

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(15);
  expect(600 - (box!.x + box!.width)).toBeGreaterThanOrEqual(15);

  const exportButton = page.getByRole("button", { name: "导出全部备份" });
  await expect(exportButton).toBeVisible();
  await expect(exportButton).toHaveCSS("height", "28px");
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
  expect(box!.x).toBeGreaterThanOrEqual(15);
  expect(360 - (box!.x + box!.width)).toBeGreaterThanOrEqual(15);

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
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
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
