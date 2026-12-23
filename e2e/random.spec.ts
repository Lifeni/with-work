import { expect, test as base, type Page } from "@playwright/test";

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

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const scroller = document.querySelector("#ww-app-main .overflow-y-auto");
    return {
      document: document.documentElement.scrollWidth > window.innerWidth,
      content: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : false,
    };
  });
  expect(overflow.document).toBe(false);
  expect(overflow.content).toBe(false);
}

test("随机入口与四个两字工具路由", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({ timeout: 20_000 });
  await page.locator('a[aria-label="随机"]').click();
  await expect(page).toHaveURL(/\/random\/wheel$/);
  await expect(page.getByRole("heading", { name: "转盘", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("随机 · 一点微小的工作");

  const nav = page.getByRole("navigation", { name: "随机工具" });
  for (const name of ["转盘", "数字", "抽签", "洗牌"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "转盘" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("footer")).toContainText("转盘");
  await expect(page.locator('[aria-label="打开文件与最近文件"]')).toHaveCount(0);

  const links = nav.getByRole("link");
  const firstTab = await links.first().boundingBox();
  const lastTab = await links.last().boundingBox();
  const main = await page.locator("#ww-app-main").boundingBox();
  expect(firstTab && lastTab && main).toBeTruthy();
  const tabsCenter = (firstTab!.x + lastTab!.x + lastTab!.width) / 2;
  expect(Math.abs(tabsCenter - (main!.x + main!.width / 2))).toBeLessThanOrEqual(2);

  const indicator = nav.locator(".ww-random-tab-indicator");
  await expect(indicator).toBeVisible();
  const indicatorBox = await indicator.boundingBox();
  const activeTabBox = await nav.getByRole("link", { name: "转盘" }).boundingBox();
  expect(indicatorBox && activeTabBox).toBeTruthy();
  expect(Math.abs(indicatorBox!.width - activeTabBox!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(indicatorBox!.x - activeTabBox!.x)).toBeLessThanOrEqual(1);

  await nav.getByRole("link", { name: "数字" }).click();
  await expect(page).toHaveURL(/\/random\/numbers$/);
  const secondIndicatorBox = await nav.locator(".ww-random-tab-indicator").boundingBox();
  const secondTabBox = await nav.getByRole("link", { name: "数字" }).boundingBox();
  expect(secondIndicatorBox && secondTabBox).toBeTruthy();
  expect(Math.abs(secondIndicatorBox!.width - secondTabBox!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(secondIndicatorBox!.x - secondTabBox!.x)).toBeLessThanOrEqual(1);
});

test("切换应用后返回文字工作区复用编辑器实例", async ({ page }) => {
  await page.goto("/");
  const editor = page.locator('[data-ww-editor="left"] .cm-editor');
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await editor.evaluate((element) => {
    Reflect.set(window, "__wwEditorElement", element);
  });

  await page.locator('a[aria-label="随机"]').click();
  await expect(page.getByRole("heading", { name: "转盘", exact: true })).toBeVisible();
  await page.locator('a[aria-label="文本"]').click();
  await expect(editor).toBeVisible();
  await expect(page).toHaveURL(/\/editor\/[0-9a-f]+$/);

  const reused = await editor.evaluate(
    (element) => Reflect.get(window, "__wwEditorElement") === element,
  );
  expect(reused).toBe(true);
});

test("命令面板切换到随机应用后焦点落到主区域", async ({ page }) => {
  await page.goto("/");
  const editor = page.locator('[data-ww-editor="left"] .cm-content');
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await editor.click();
  await page.keyboard.press("Control+K");
  const input = page.getByRole("combobox", { name: "搜索命令" });
  await expect(input).toBeFocused();
  await input.fill("转到随机");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/random\/wheel$/);
  await expect(page.getByRole("heading", { name: "转盘", exact: true })).toBeVisible();
  await expect(page.locator("#ww-app-main")).toBeFocused();
});

test("随机转盘可以抽取并记录结果", async ({ page }) => {
  await page.goto("/random/wheel");
  await page.getByRole("textbox", { name: "转盘选项" }).fill("甲\n乙\n丙");
  await page.getByRole("button", { name: "开始抽取" }).click();

  const result = page.locator('[aria-live="polite"]').filter({ hasText: "抽中：" });
  await expect(result).toContainText("抽中：");
  expect(await result.innerText()).toMatch(/甲|乙|丙/);
  await expect(page.getByRole("list", { name: "最近结果" })).toContainText("抽中：");
});

test("随机转盘正常动画期间锁定控件并在结束后展示结果", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/random/wheel");
  const options = page.getByRole("textbox", { name: "转盘选项" });
  await options.fill("甲\n乙\n丙");
  await page.getByRole("button", { name: "开始抽取" }).click();

  await expect(page.getByText("正在转动…")).toBeVisible();
  await expect(options).toBeDisabled();
  await expect(page.getByRole("button", { name: "转动中…" })).toBeDisabled();
  const result = page.locator('#ww-app-main [aria-live="polite"]').filter({ hasText: "抽中：" });
  await expect(result).toBeVisible({ timeout: 8_000 });
  await expect(options).toBeEnabled();
  await expect(page.getByRole("button", { name: "开始抽取" })).toBeEnabled();
});

test("随机转盘抽中后移出时保持当前盘面与结果一致", async ({ page }) => {
  await page.goto("/random/wheel");
  await page.getByRole("textbox", { name: "转盘选项" }).fill("甲\n乙\n丙");
  await page.getByRole("button", { name: "抽中后移出" }).click();
  await page.getByRole("button", { name: "开始抽取" }).click();

  const result = page.locator('#ww-app-main [aria-live="polite"]').filter({ hasText: "抽中：" });
  await expect(result).toBeVisible();
  const wheelPaths = page.locator('#ww-app-main svg[viewBox="0 0 320 320"] path');
  await expect(wheelPaths).toHaveCount(3);

  await page.getByRole("button", { name: "开始抽取" }).click();
  await expect(wheelPaths).toHaveCount(2);
});

test("随机转盘移出后仅剩一项时禁止继续抽取并可恢复", async ({ page }) => {
  await page.goto("/random/wheel");
  await page.getByRole("textbox", { name: "转盘选项" }).fill("甲\n乙");
  await page.getByRole("button", { name: "抽中后移出" }).click();
  await page.getByRole("button", { name: "开始抽取" }).click();
  await expect(
    page.locator('#ww-app-main [aria-live="polite"]').filter({ hasText: "抽中：" }),
  ).toBeVisible();

  await expect(page.getByRole("alert")).toContainText("可用选项不足 2 个");
  await expect(page.getByRole("button", { name: "开始抽取" })).toBeDisabled();
  await page.getByRole("button", { name: "恢复选项" }).click();
  await expect(page.getByRole("button", { name: "开始抽取" })).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("随机数字与快捷骰子生成有效结果", async ({ page }) => {
  await page.goto("/random/numbers");
  await page.getByLabel("最小值").fill("1");
  await page.getByLabel("最大值").fill("1");
  await page.getByLabel("生成数量").fill("1");
  await page.getByRole("button", { name: "生成随机数字" }).click();

  const result = page.locator('#ww-app-main [aria-live="polite"]');
  await expect(result).toContainText("数字 · 1 个");
  await expect(result).toContainText("1");

  await page.getByRole("button", { name: "D6" }).click();
  await expect(result).toContainText("D6");
  const value = Number(await result.locator("span").last().innerText());
  expect(value).toBeGreaterThanOrEqual(1);
  expect(value).toBeLessThanOrEqual(6);
});

test("切换随机工具标签保留完整结果", async ({ page }) => {
  await page.goto("/random/numbers");
  await page.getByLabel("最小值").fill("1");
  await page.getByLabel("最大值").fill("1");
  await page.getByLabel("生成数量").fill("1");
  await page.getByRole("button", { name: "生成随机数字" }).click();
  await expect(page.getByText("数字 · 1 个")).toBeVisible();

  const nav = page.getByRole("navigation", { name: "随机工具" });
  await nav.getByRole("link", { name: "抽签" }).click();
  await expect(page).toHaveURL(/\/random\/pick$/);
  await nav.getByRole("link", { name: "数字" }).click();
  await expect(page).toHaveURL(/\/random\/numbers$/);
  await expect(page.getByText("数字 · 1 个")).toBeVisible();
});

test("切换应用后返回随机应用仍可恢复标签结果", async ({ page }) => {
  await page.goto("/random/numbers");
  await page.getByLabel("最小值").fill("1");
  await page.getByLabel("最大值").fill("1");
  await page.getByLabel("生成数量").fill("1");
  await page.getByRole("button", { name: "生成随机数字" }).click();
  await expect(page.getByText("数字 · 1 个")).toBeVisible();

  await page.locator('a[aria-label="文本"]').click();
  await expect(page.locator('[data-ww-editor="left"] .cm-editor')).toBeVisible({
    timeout: 20_000,
  });
  await page.locator('a[aria-label="随机"]').click();
  await expect(page).toHaveURL(/\/random\/wheel$/);
  await page
    .getByRole("navigation", { name: "随机工具" })
    .getByRole("link", { name: "数字" })
    .click();
  await expect(page).toHaveURL(/\/random\/numbers$/);
  await expect(page.getByText("数字 · 1 个")).toBeVisible();
});

test("抽签一次抽取多个不重复结果", async ({ page }) => {
  await page.goto("/random/pick");
  await page.getByRole("textbox", { name: "候选项名单" }).fill("甲\n乙\n丙\n丁");
  await page.getByLabel("每次抽取数量").fill("2");
  await page.getByRole("button", { name: "抽取 2 位" }).click();

  const result = page.locator('[aria-live="polite"]').filter({ hasText: "本次抽中" });
  await expect(result).toContainText("本次抽中");
  await expect(result.locator("span.rounded-md")).toHaveCount(2);
});

test("洗牌可以生成均衡的两组", async ({ page }) => {
  await page.goto("/random/shuffle");
  await page.getByRole("textbox", { name: "项目列表" }).fill("甲\n乙\n丙\n丁");
  await page.getByRole("button", { name: "均衡分组" }).click();
  await page.getByRole("button", { name: "生成分组" }).click();

  const result = page.locator('[aria-live="polite"]').filter({ hasText: "第 1 组" });
  await expect(result).toContainText("第 1 组");
  await expect(result).toContainText("第 2 组");
  await expect(result.locator("section")).toHaveCount(2);
});

test("随机应用在 320px 窄屏与超长文本下不产生横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const longToken = "L".repeat(160);

  await page.goto("/random/wheel");
  await expect(page.getByRole("heading", { name: "转盘", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "转盘选项" }).fill(`${longToken}\n短项`);
  await expectNoHorizontalOverflow(page);

  await page.goto("/random/numbers");
  await expect(page.getByRole("heading", { name: "数字" })).toBeVisible();
  await page.getByLabel("最小值").fill("-9007199254740991");
  await page.getByLabel("最大值").fill("9007199254740991");
  await expectNoHorizontalOverflow(page);

  await page.goto("/random/pick");
  await expect(page.getByRole("heading", { name: "抽签" })).toBeVisible();
  await page.getByRole("textbox", { name: "候选项名单" }).fill(longToken);
  await page.getByRole("button", { name: /抽取/ }).click();
  await expect(page.getByText("本次抽中")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.goto("/random/shuffle");
  await expect(page.getByRole("heading", { name: "洗牌" })).toBeVisible();
  await page.getByRole("textbox", { name: "项目列表" }).fill(longToken);
  await page.getByRole("button", { name: "开始洗牌" }).click();
  await expect(page.locator("#ww-app-main ol")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  const activeTab = page
    .getByRole("navigation", { name: "随机工具" })
    .getByRole("link", { name: "洗牌" });
  const activeTabVisible = await activeTab.evaluate((element) => {
    const nav = element.closest("nav")!;
    const tabRect = element.getBoundingClientRect();
    const navRect = nav.getBoundingClientRect();
    return tabRect.left >= navRect.left - 1 && tabRect.right <= navRect.right + 1;
  });
  expect(activeTabVisible).toBe(true);
});

test("手机端随机工具标签完整、主操作粘性可见并能展示结果", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/random/wheel");

  const nav = page.getByRole("navigation", { name: "随机工具" });
  const navBox = await nav.boundingBox();
  expect(navBox).toBeTruthy();
  const linkWidths: number[] = [];
  for (const name of ["转盘", "数字", "抽签", "洗牌"]) {
    const link = nav.getByRole("link", { name });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.height).toBeGreaterThanOrEqual(32);
    linkWidths.push(box!.width);
    expect(box!.x).toBeGreaterThanOrEqual(navBox!.x - 1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(navBox!.x + navBox!.width + 1);
  }
  expect(Math.max(...linkWidths) - Math.min(...linkWidths)).toBeLessThanOrEqual(1);

  const actionBar = page.locator("[data-ww-mobile-action]");
  await expect(actionBar).toBeVisible();
  const wheel = page.locator('#ww-app-main svg[viewBox="0 0 320 320"]');
  await expect(wheel).toBeInViewport();
  const start = actionBar.getByRole("button", { name: "开始抽取" });
  await expect(start).toBeInViewport();
  expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await page.getByRole("textbox", { name: "转盘选项" }).fill("甲\n乙\n丙");
  await expect(start).toBeInViewport();
  await start.click();
  await expect(
    page.locator('#ww-app-main [aria-live="polite"]').filter({ hasText: "抽中：" }),
  ).toContainText("抽中：");
  await expect(wheel).toBeInViewport();

  await page.goto("/random/numbers");
  const generate = page
    .locator("[data-ww-mobile-action]")
    .getByRole("button", { name: "生成随机数字" });
  await expect(generate).toBeInViewport();
  await generate.click();
  const numberResult = page.locator('#ww-app-main [aria-live="polite"]');
  await expect(numberResult).toContainText("数字 · 1 个");
  await expect(numberResult).toBeInViewport();

  await page.goto("/random/pick");
  await page.getByRole("textbox", { name: "候选项名单" }).fill("甲\n乙\n丙");
  const draw = page
    .locator("[data-ww-mobile-action]")
    .getByRole("button", { name: "抽取", exact: true });
  await expect(draw).toBeInViewport();
  await draw.click();
  const pickResult = page.locator('#ww-app-main [aria-live="polite"]').filter({
    hasText: "本次抽中",
  });
  await expect(pickResult).toBeVisible();
  await expect(pickResult).toBeInViewport();

  await page.goto("/random/shuffle");
  await page.getByRole("textbox", { name: "项目列表" }).fill("甲\n乙\n丙\n丁");
  const shuffle = page.locator("[data-ww-mobile-action]").getByRole("button", { name: "开始洗牌" });
  await expect(shuffle).toBeInViewport();
  await shuffle.click();
  const shuffleResult = page.locator('#ww-app-main [aria-live="polite"] ol');
  await expect(shuffleResult).toBeVisible();
  await expect(shuffleResult).toBeInViewport();
});

test("矮视口下工作台侧栏可滚动访问底部入口", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 360 });
  await page.goto("/random/wheel");
  await expect(page.getByRole("heading", { name: "转盘", exact: true })).toBeVisible();

  const rail = page.locator('aside[aria-label="工作台应用与全局工具"]');
  const scrollable = await rail.evaluate((element) => element.scrollHeight > element.clientHeight);
  expect(scrollable).toBe(true);
  await rail.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(page.getByRole("button", { name: "设置" })).toBeInViewport();
});

test("数字与洗牌主按钮保持间距并撑满卡片", async ({ page }) => {
  await page.setViewportSize({ width: 802, height: 781 });
  for (const { path, buttonName } of [
    { path: "/random/numbers", buttonName: "生成随机数字" },
    { path: "/random/shuffle", buttonName: "开始洗牌" },
  ]) {
    await page.goto(path);
    const button = page.getByRole("button", { name: buttonName });
    await expect(button).toBeVisible();
    const metrics = await button.evaluate((element) => {
      const card = element.closest("section")!;
      const style = getComputedStyle(element);
      const cardStyle = getComputedStyle(card);
      return {
        marginTop: style.marginTop,
        width: element.getBoundingClientRect().width,
        contentWidth:
          card.clientWidth -
          Number.parseFloat(cardStyle.paddingLeft) -
          Number.parseFloat(cardStyle.paddingRight),
      };
    });
    expect(metrics.marginTop).toBe("16px");
    expect(Math.abs(metrics.width - metrics.contentWidth)).toBeLessThanOrEqual(1);
  }
});
