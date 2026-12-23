import { devices, expect, test as base } from "@playwright/test";

const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await use(errors);
      expect(errors, "页面不应出现未捕获的运行时异常").toEqual([]);
    },
    { auto: true },
  ],
});

test.use({
  userAgent: devices["iPhone 13"].userAgent,
  deviceScaleFactor: devices["iPhone 13"].deviceScaleFactor,
  isMobile: devices["iPhone 13"].isMobile,
  hasTouch: devices["iPhone 13"].hasTouch,
  viewport: { width: 390, height: 844 },
});

test("手机壳层使用底部导航、全屏设置与触控尺寸", async ({ page }) => {
  await page.goto("/schedule");

  await expect(page.locator('aside[aria-label="工作台应用与全局工具"]')).toHaveCount(0);
  const nav = page.getByRole("navigation", { name: "工作台应用" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link")).toHaveCount(3);
  const segmentedRadii = await page
    .getByRole("group", { name: "日程任务视图" })
    .evaluate((group) => ({
      outer: getComputedStyle(group).borderRadius,
      inner: getComputedStyle(group.querySelector("button")!).borderRadius,
    }));
  expect(segmentedRadii).toEqual({ outer: "16px", inner: "13px" });
  const targets = await nav.locator("a, button").evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
  );
  expect(targets).toHaveLength(4);
  expect(targets.every((target) => target.width >= 44 && target.height >= 44)).toBe(true);

  await nav.getByRole("button", { name: "更多" }).click();
  const more = page.getByRole("dialog", { name: "更多" });
  await expect(more).toBeVisible();
  await expect(more).toContainText("导入备份");
  await expect(more).toContainText("导出全部备份");
  await expect(more).toContainText("清空所有数据");
  await expect(more.getByRole("button", { name: "打开文本文件" })).toHaveCount(0);
  const moreBox = await more.boundingBox();
  expect(moreBox?.width).toBe(390);
  expect((moreBox?.y ?? 0) + (moreBox?.height ?? 0)).toBeGreaterThanOrEqual(838);
  expect(moreBox?.height ?? 0).toBeLessThan(844);

  await more.getByRole("button", { name: "设置", exact: true }).click();
  await expect(more).toHaveCount(0);
  const settings = page.getByRole("dialog", { name: "设置" });
  await expect(settings).toBeVisible();
  const settingsBox = await settings.boundingBox();
  expect(settingsBox?.width).toBe(390);
  expect(settingsBox?.height).toBe(844);
  const closeBox = await settings.getByRole("button", { name: "关闭对话框" }).boundingBox();
  expect(closeBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(closeBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  const themeTabs = await settings
    .locator(".ww-theme-switch .n-radio-button")
    .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
  expect(themeTabs).toHaveLength(3);
  expect(themeTabs.every((height) => height >= 40)).toBe(true);
  const actionLinks = settings.locator("a.n-button");
  await expect(actionLinks).toHaveCount(3);
  const linkSizes = await actionLinks.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
  );
  expect(linkSizes.every((size) => size.width >= 40 && size.height >= 40)).toBe(true);
  await settings.getByRole("button", { name: "关闭对话框" }).click();
  await expect(settings).toHaveCount(0);
});

test("手机更多面板可启动命令面板并切换应用", async ({ page }) => {
  await page.goto("/schedule");
  const nav = page.getByRole("navigation", { name: "工作台应用" });
  await nav.getByRole("button", { name: "更多" }).click();
  await page
    .getByRole("dialog", { name: "更多" })
    .getByRole("button", { name: "命令面板" })
    .click();

  const palette = page.getByRole("dialog", { name: "命令面板" });
  await expect(palette).toBeVisible();
  const paletteBox = await palette.boundingBox();
  expect(paletteBox?.width ?? 0).toBeGreaterThan(350);
  await palette.getByRole("button", { name: "关闭命令面板" }).click();
  await expect(palette).toHaveCount(0);

  await nav.getByRole("link", { name: "随机" }).click();
  await expect(page).toHaveURL(/\/random\/wheel$/);
  await nav.getByRole("link", { name: "文本" }).click();
  await expect(page).toHaveURL(/\/editor\/[0-9a-f]+$/);
  await expect(page.locator('aside[aria-label="工作台应用与全局工具"]')).toHaveCount(0);
});

test("手机视口在 320/430 与触控横屏下不横向溢出并保持紧凑壳层", async ({ page }) => {
  for (const viewport of [
    { width: 320, height: 700 },
    { width: 430, height: 932 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/random/numbers");
    await expect(page.getByRole("navigation", { name: "工作台应用" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  }

  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/schedule");
  await expect(page.locator('aside[aria-label="工作台应用与全局工具"]')).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "工作台应用" })).toBeVisible();
});

test("手机端工作区菜单支持重命名当前工作区并自动聚焦输入框", async ({ page }) => {
  await page.goto("/schedule");
  const nav = page.getByRole("navigation", { name: "工作台应用" });
  await nav.getByRole("link", { name: "文本" }).click();
  await expect(page.getByRole("tab", { name: "工作区 1" })).toBeVisible();

  await page.getByRole("button", { name: "工作区操作" }).click();
  await page.getByRole("menuitem", { name: "重命名当前" }).click();

  const input = page.getByLabel("重命名工作区");
  await expect(input).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill("新名称");
  await input.press("Enter");
  await expect(page.getByRole("tab", { name: "新名称" })).toBeVisible();
});
