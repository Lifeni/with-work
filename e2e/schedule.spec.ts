import { expect, test as base } from "@playwright/test";

function localDateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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

test("日程应用入口、月历与空状态", async ({ page }) => {
  await page.goto("/random/wheel");
  await page.locator('a[aria-label="日程"]').click();
  await expect(page).toHaveURL(/\/schedule$/);
  await expect(page.getByRole("heading", { name: "日程" })).toBeVisible();
  await expect(page).toHaveTitle("日程 · 一点微小的工作");
  await expect(page.locator("#ww-app-main")).toHaveAttribute("aria-label", "日程");
  await expect(page.locator('a[aria-label="日程"]')).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "工作台应用" }).getByRole("link")).toHaveCount(
    3,
  );
  await expect(page.locator('button[aria-label="打开文件与最近文件"]')).toHaveCount(0);
  await expect(page.locator("footer")).toContainText("日程");
  await expect(page.getByRole("group", { name: "月历" }).getByRole("button")).toHaveCount(42);
  await expect(
    page
      .locator(".n-input", { has: page.getByLabel("新任务截止日期") })
      .locator(".n-input__placeholder"),
  ).toHaveCount(0);
  await expect(page.getByText("这一天还没有日程")).toBeVisible();
  await expect(page.getByText("还没有任务，先添加一条待办吧。")).toBeVisible();
});

test("月历可切换月份、选择日期并回到今天", async ({ page }) => {
  await page.goto("/schedule");
  const now = new Date();
  const currentLabel = `${now.getFullYear()}年${now.getMonth() + 1}月`;
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextLabel = `${next.getFullYear()}年${next.getMonth() + 1}月`;

  await expect(page.getByRole("heading", { name: currentLabel, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "下个月" }).click();
  await expect(page.getByRole("heading", { name: nextLabel, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "上个月" }).click();
  await expect(page.getByRole("heading", { name: currentLabel, exact: true })).toBeVisible();

  const dayOne = page.getByRole("group", { name: "月历" }).getByRole("button", {
    name: new RegExp(`^${now.getFullYear()}年${now.getMonth() + 1}月1日`),
  });
  await dayOne.click();
  await expect(dayOne).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "下个月" }).click();
  await page.getByRole("button", { name: "今天" }).click();
  await expect(page.getByRole("heading", { name: currentLabel, exact: true })).toBeVisible();
});

test("日程可新增校验、排序、编辑与删除", async ({ page }) => {
  await page.goto("/schedule");
  const now = new Date();
  const eventDate = new Date(now.getFullYear() + 1, now.getMonth(), 2);
  const eventDateKey = localDateKey(eventDate);
  const eventYear = eventDate.getFullYear();
  const eventMonth = eventDate.getMonth() + 1;

  await page.getByRole("button", { name: "新建日程" }).click();
  await page.getByRole("button", { name: "添加日程" }).click();
  await expect(page.getByRole("alert")).toContainText("请输入日程标题。");
  for (const label of ["日程日期", "开始时间", "结束时间"]) {
    await expect(
      page.locator(".n-input", { has: page.getByLabel(label) }).locator(".n-input__placeholder"),
    ).toHaveCount(0);
  }

  await page.getByLabel("日程标题").fill("错误时间");
  await page.getByLabel("日程日期").fill(eventDateKey);
  await page.getByLabel("开始时间").fill("10:00");
  await page.getByLabel("结束时间").fill("09:00");
  await page.getByRole("button", { name: "添加日程" }).click();
  await expect(page.getByRole("alert")).toContainText("结束时间需晚于开始时间。");
  await page.getByRole("button", { name: "取消", exact: true }).click();

  await page.getByRole("button", { name: "新建日程" }).click();
  await page.getByLabel("日程标题").fill("项目周会");
  await page.getByLabel("日程日期").fill(eventDateKey);
  await page.getByLabel("开始时间").fill("09:30");
  await page.getByLabel("结束时间").fill("10:30");
  await page.getByLabel("日程备注").fill("会议室 A");
  await page.getByRole("button", { name: "添加日程" }).click();

  await expect(
    page.getByRole("heading", { name: `${eventYear}年${eventMonth}月`, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: new RegExp(`${eventYear}年${eventMonth}月2日`) }),
  ).toBeVisible();
  const eventList = page.getByRole("list", { name: "当日日程" });
  await expect(eventList).toContainText("项目周会");
  await expect(eventList).toContainText("09:30–10:30");
  await expect(eventList).toContainText("会议室 A");
  const targetDay = page
    .getByRole("group", { name: "月历" })
    .getByRole("button", { name: new RegExp(`^${eventYear}年${eventMonth}月2日`) });
  await expect(targetDay).toHaveAttribute("aria-label", /1 项日程/);
  await expect(targetDay).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "新建日程" }).click();
  await page.getByLabel("日程标题").fill("全天复盘");
  await page.getByRole("button", { name: "添加日程" }).click();
  await expect(eventList.locator("li")).toHaveCount(2);
  await expect(eventList.locator("li").first()).toContainText("全天");
  await expect(eventList.locator("li").first()).toContainText("全天复盘");
  await expect(targetDay).toHaveAttribute("aria-label", /2 项日程/);

  await page.getByRole("button", { name: "编辑日程：项目周会" }).click();
  await expect(page.getByLabel("日程标题")).toHaveValue("项目周会");
  await expect(page.getByLabel("日程标题")).toBeFocused();
  await page.getByLabel("日程标题").fill("项目周会（改）");
  await page.getByLabel("结束时间").fill("11:00");
  await page.getByRole("button", { name: "保存修改" }).click();
  await expect(eventList).toContainText("项目周会（改）");
  await expect(eventList).toContainText("09:30–11:00");
  await expect(page.getByRole("button", { name: "编辑日程：项目周会（改）" })).toBeFocused();

  await page.getByRole("button", { name: "删除日程：项目周会（改）" }).click();
  await expect(page.getByRole("dialog")).toContainText("删除日程");
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await expect(eventList).not.toContainText("项目周会（改）");
  await expect(eventList).toContainText("全天复盘");
  await expect(targetDay).toHaveAttribute("aria-label", /1 项日程/);
  await expect(page.getByRole("button", { name: "编辑日程：全天复盘" })).toBeFocused();
});

test("任务支持新增、完成切换、筛选、编辑与删除", async ({ page }) => {
  await page.goto("/schedule");
  const now = new Date();
  const taskDate = new Date(now.getFullYear() + 1, now.getMonth(), 3);
  const taskDateKey = localDateKey(taskDate);
  const taskYear = taskDate.getFullYear();
  const taskMonth = taskDate.getMonth() + 1;
  const editedTaskDate = new Date(now.getFullYear() + 1, now.getMonth(), 4);
  const editedTaskDateKey = localDateKey(editedTaskDate);
  const editedTaskDay = editedTaskDate.getDate();

  await expect(page.getByRole("button", { name: "添加", exact: true })).toBeDisabled();
  await page.getByLabel("新任务标题").fill("整理周报");
  await page.getByLabel("新任务截止日期").fill(taskDateKey);
  await page
    .getByRole("group", { name: "新任务优先级" })
    .getByRole("button", { name: "高" })
    .click();
  await page.getByRole("button", { name: "添加", exact: true }).click();

  const taskList = page.getByRole("list", { name: "任务列表" });
  await expect(taskList).toContainText("整理周报");
  await expect(taskList).toContainText("高优先级");
  await expect(taskList).toContainText(`${taskYear}年${taskMonth}月3日 到期`);
  await expect(page.getByText("待办 1 · 已完成 0")).toBeVisible();

  const completeCheckbox = page.getByRole("checkbox", { name: "标记为已完成：整理周报" });
  await completeCheckbox.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "标记为未完成：整理周报" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByText("待办 0 · 已完成 1")).toBeVisible();

  const filterGroup = page.getByRole("group", { name: "任务筛选" });
  await filterGroup.getByRole("button", { name: "待办" }).click();
  await expect(page.getByText("没有待办任务。")).toBeVisible();
  await expect(taskList).toHaveCount(0);
  await filterGroup.getByRole("button", { name: "已完成" }).click();
  await expect(taskList).toContainText("整理周报");

  await page.getByRole("checkbox", { name: "标记为未完成：整理周报" }).click();
  await expect(page.getByText("待办 1 · 已完成 0")).toBeVisible();
  await expect(page.getByText("还没有已完成的任务。")).toBeVisible();
  await expect(
    page.getByRole("group", { name: "任务筛选" }).getByRole("button", { name: "已完成" }),
  ).toBeFocused();
  await filterGroup.getByRole("button", { name: "全部" }).click();

  await page.getByRole("button", { name: "编辑任务：整理周报" }).click();
  await expect(page.getByLabel("编辑任务标题")).toBeFocused();
  await page.getByLabel("编辑任务标题").fill("整理周报（终稿）");
  await page.getByLabel("编辑任务截止日期").fill(editedTaskDateKey);
  await page
    .getByRole("group", { name: "编辑任务优先级" })
    .getByRole("button", { name: "中" })
    .click();
  await page.getByRole("button", { name: "保存修改" }).click();
  await expect(taskList).toContainText("整理周报（终稿）");
  await expect(taskList).toContainText("中优先级");
  await expect(taskList).toContainText(`${taskYear}年${taskMonth}月${editedTaskDay}日 到期`);
  await expect(page.getByRole("button", { name: "编辑任务：整理周报（终稿）" })).toBeFocused();

  await page.getByRole("button", { name: "删除任务：整理周报（终稿）" }).click();
  await expect(page.getByRole("dialog")).toContainText("删除任务");
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await expect(page.getByText("还没有任务，先添加一条待办吧。")).toBeVisible();
  await expect(page.getByText("待办 0 · 已完成 0")).toBeVisible();
  await expect(page.getByLabel("新任务标题")).toBeFocused();
});

test("编辑任务时切换筛选隐藏条目，取消后焦点回到可用控件", async ({ page }) => {
  await page.goto("/schedule");
  await page.getByLabel("新任务标题").fill("待筛出任务");
  await page.getByRole("button", { name: "添加", exact: true }).click();
  await expect(page.getByRole("list", { name: "任务列表" })).toContainText("待筛出任务");

  await page.getByRole("button", { name: "编辑任务：待筛出任务" }).click();
  await expect(page.getByLabel("编辑任务标题")).toBeFocused();
  await page
    .getByRole("group", { name: "任务筛选" })
    .getByRole("button", { name: "已完成" })
    .click();
  await expect(page.getByRole("list", { name: "任务列表" })).toHaveCount(0);

  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByLabel("新任务标题")).toBeFocused();
});

test("手机端默认展示一周日程，并可切换任务与打开月历选择日期", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "日程" })).toBeVisible();

  const views = page.getByRole("group", { name: "日程任务视图" });
  const agendaTab = views.getByRole("button", { name: "日程", exact: true });
  const tasksTab = views.getByRole("button", { name: "任务", exact: true });
  await expect(agendaTab).toHaveAttribute("aria-pressed", "true");
  expect((await agendaTab.boundingBox())?.height).toBeGreaterThanOrEqual(32);

  const week = page.getByRole("group", { name: "一周日期" });
  await expect(week).toBeVisible();
  await expect(week.getByRole("button")).toHaveCount(7);
  expect((await week.getByRole("button").first().boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole("group", { name: "月历" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "新建日程" })).toBeInViewport();
  const calendarButton = page.getByRole("button", { name: "月历", exact: true });
  await expect(calendarButton).toBeInViewport();
  expect((await calendarButton.boundingBox())?.height).toBeGreaterThanOrEqual(32);

  await calendarButton.click();
  const dialog = page.getByRole("dialog", { name: "选择日期" });
  await expect(dialog).toContainText("选择日期");
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox?.width).toBe(390);
  expect(dialogBox?.height).toBe(844);
  const calendar = dialog.getByRole("group", { name: "月历" });
  await expect(calendar.getByRole("button")).toHaveCount(42);
  const monthButtonSizes = await calendar.getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const rect = button.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
  );
  expect(monthButtonSizes.every((size) => size.width >= 44 && size.height >= 44)).toBe(true);

  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const target = calendar.getByRole("button", {
    name: new RegExp(
      `^${tomorrow.getFullYear()}年${tomorrow.getMonth() + 1}月${tomorrow.getDate()}日`,
    ),
  });
  await target.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("heading", {
      name: new RegExp(
        `${tomorrow.getFullYear()}年${tomorrow.getMonth() + 1}月${tomorrow.getDate()}日`,
      ),
    }),
  ).toBeVisible();

  await tasksTab.click();
  await expect(tasksTab).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("新任务标题")).toBeVisible();
  await expect(page.getByLabel("新任务标题")).toBeInViewport();
  await expect(week).toBeHidden();

  await page.getByLabel("新任务标题").fill("未保存的草稿");
  await agendaTab.click();
  await expect(week).toBeVisible();
  await tasksTab.click();
  await expect(page.getByLabel("新任务标题")).toHaveValue("未保存的草稿");
});

test("手机端 320px 月历日期仍保持 44px 触控尺寸且无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/schedule");
  const week = page.getByRole("group", { name: "一周日期" });
  await expect(week).toBeVisible();
  const weekSizes = await week.getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const rect = button.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
  );
  expect(weekSizes).toHaveLength(7);
  expect(weekSizes.every((size) => size.width >= 44 && size.height >= 44)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole("button", { name: "月历", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "选择日期" });
  await expect(dialog).toBeVisible();
  const sizes = await dialog
    .getByRole("group", { name: "月历" })
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    );
  expect(sizes.length).toBeGreaterThan(27);
  expect(sizes.every((size) => size.width >= 44 && size.height >= 44)).toBe(true);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  );
});

test("手机端通过操作菜单编辑、完成与删除日程和任务", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule");

  await page.getByRole("button", { name: "新建日程" }).click();
  await page.getByLabel("日程标题").fill("手机日程");
  await page.getByRole("button", { name: "添加日程" }).click();
  const eventList = page.getByRole("list", { name: "当日日程" });
  await expect(eventList).toContainText("手机日程");

  const eventAction = page.getByRole("button", { name: "日程操作：手机日程" });
  expect((await eventAction.boundingBox())?.height).toBeGreaterThanOrEqual(40);
  await eventAction.click();
  const eventMenu = page.getByRole("menu", { name: "日程操作" });
  await eventMenu.getByRole("menuitem", { name: "编辑日程" }).click();
  await expect(page.getByLabel("日程标题")).toBeFocused();
  await page.getByLabel("日程标题").fill("手机日程（改）");
  await page.getByRole("button", { name: "保存修改" }).click();
  await expect(eventList).toContainText("手机日程（改）");
  await expect(page.getByRole("button", { name: "日程操作：手机日程（改）" })).toBeFocused();

  const editedEventAction = page.getByRole("button", { name: "日程操作：手机日程（改）" });
  await editedEventAction.click();
  await page
    .getByRole("menu", { name: "日程操作" })
    .getByRole("menuitem", { name: "删除日程" })
    .click();
  const eventDeleteDialog = page.getByRole("dialog", { name: "删除日程" });
  await expect(eventDeleteDialog).toContainText("手机日程（改）");
  await eventDeleteDialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(eventDeleteDialog).toHaveCount(0);
  await expect(editedEventAction).toBeFocused();

  await editedEventAction.click();
  await page
    .getByRole("menu", { name: "日程操作" })
    .getByRole("menuitem", { name: "删除日程" })
    .click();
  await expect(eventDeleteDialog).toContainText("手机日程（改）");
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await expect(eventList).toHaveCount(0);

  await page.getByRole("button", { name: "任务", exact: true }).click();
  await page.getByLabel("新任务标题").fill("手机任务");
  await page.getByRole("button", { name: "添加", exact: true }).click();
  const taskList = page.getByRole("list", { name: "任务列表" });
  await expect(taskList).toContainText("手机任务");

  const checkbox = page.getByRole("checkbox", { name: "标记为已完成：手机任务" });
  expect((await checkbox.boundingBox())?.height).toBeGreaterThanOrEqual(40);
  expect((await checkbox.boundingBox())?.width).toBeGreaterThanOrEqual(40);

  const taskAction = page.getByRole("button", { name: "任务操作：手机任务" });
  expect((await taskAction.boundingBox())?.height).toBeGreaterThanOrEqual(40);
  await taskAction.click();
  await page
    .getByRole("menu", { name: "任务操作" })
    .getByRole("menuitem", { name: "编辑任务" })
    .click();
  await expect(page.getByLabel("编辑任务标题")).toBeFocused();
  await page.getByLabel("编辑任务标题").fill("手机任务（改）");
  await page.getByRole("button", { name: "保存修改" }).click();
  await expect(taskList).toContainText("手机任务（改）");
  await expect(page.getByRole("button", { name: "任务操作：手机任务（改）" })).toBeFocused();

  const editedTaskAction = page.getByRole("button", { name: "任务操作：手机任务（改）" });
  await editedTaskAction.click();
  await page
    .getByRole("menu", { name: "任务操作" })
    .getByRole("menuitem", { name: "删除任务" })
    .click();
  const taskDeleteDialog = page.getByRole("dialog", { name: "删除任务" });
  await expect(taskDeleteDialog).toContainText("手机任务（改）");
  await taskDeleteDialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(taskDeleteDialog).toHaveCount(0);
  await expect(editedTaskAction).toBeFocused();

  await editedTaskAction.click();
  await page
    .getByRole("menu", { name: "任务操作" })
    .getByRole("menuitem", { name: "删除任务" })
    .click();
  await expect(taskDeleteDialog).toContainText("手机任务（改）");
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await expect(page.getByText("还没有任务，先添加一条待办吧。")).toBeVisible();
});

test("日程与任务在刷新后从本地存储恢复", async ({ page }) => {
  await page.goto("/schedule");

  await page.getByRole("button", { name: "新建日程" }).click();
  await page.getByLabel("日程标题").fill("持久化日程");
  await page.getByRole("button", { name: "添加日程" }).click();
  await expect(page.getByRole("list", { name: "当日日程" })).toContainText("持久化日程");

  await page.getByLabel("新任务标题").fill("持久化任务");
  await page.getByRole("button", { name: "添加", exact: true }).click();
  await expect(page.getByRole("list", { name: "任务列表" })).toContainText("持久化任务");
  await expect(page.getByText("今日日程 1")).toBeVisible();
  await expect(page.getByText("待办任务 1")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "日程" })).toBeVisible();
  await expect(page.getByRole("list", { name: "当日日程" })).toContainText("持久化日程");
  await expect(page.getByRole("list", { name: "任务列表" })).toContainText("持久化任务");
  await expect(page.getByText("今日日程 1")).toBeVisible();
  await expect(page.getByText("待办任务 1")).toBeVisible();
});

test("日程应用在 320px 窄屏与超长文本下不产生横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/schedule");
  const longTitle = "T".repeat(120);
  const longNote = "N".repeat(300);

  await page.getByRole("button", { name: "新建日程" }).click();
  await page.getByLabel("日程标题").fill(longTitle);
  await page.getByLabel("日程备注").fill(longNote);
  await page.getByRole("button", { name: "添加日程" }).click();

  await expect(page.getByRole("list", { name: "当日日程" })).toContainText(longTitle);

  await page.getByRole("button", { name: "任务", exact: true }).click();
  const taskDateBox = await page.getByLabel("新任务截止日期").boundingBox();
  expect(taskDateBox?.width).toBeGreaterThan(150);
  await page.getByLabel("新任务标题").fill(longTitle);
  await page.getByRole("button", { name: "添加", exact: true }).click();

  await expect(page.getByRole("list", { name: "任务列表" })).toContainText(longTitle);

  await page.getByRole("button", { name: "日程", exact: true }).click();
  await page.getByRole("button", { name: `日程操作：${longTitle}` }).click();
  await page
    .getByRole("menu", { name: "日程操作" })
    .getByRole("menuitem", { name: "删除日程" })
    .click();
  const eventDialog = page.getByRole("dialog");
  await expect(eventDialog).toContainText("删除日程");
  const eventDialogOverflow = await eventDialog.evaluate(
    (dialog) => dialog.scrollWidth > dialog.clientWidth + 1,
  );
  expect(eventDialogOverflow).toBe(false);
  await page.getByRole("button", { name: "取消", exact: true }).click();

  await page.getByRole("button", { name: "任务", exact: true }).click();
  await page.getByRole("button", { name: `任务操作：${longTitle}` }).click();
  await page
    .getByRole("menu", { name: "任务操作" })
    .getByRole("menuitem", { name: "编辑任务" })
    .click();
  const editDateBox = await page.getByLabel("编辑任务截止日期").boundingBox();
  expect(editDateBox?.width).toBeGreaterThan(150);
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("button", { name: `任务操作：${longTitle}` })).toBeFocused();

  await page.getByRole("button", { name: `任务操作：${longTitle}` }).click();
  await page
    .getByRole("menu", { name: "任务操作" })
    .getByRole("menuitem", { name: "删除任务" })
    .click();
  const taskDialog = page.getByRole("dialog");
  await expect(taskDialog).toContainText("删除任务");
  const taskDialogOverflow = await taskDialog.evaluate(
    (dialog) => dialog.scrollWidth > dialog.clientWidth + 1,
  );
  expect(taskDialogOverflow).toBe(false);
  await page.getByRole("button", { name: "取消", exact: true }).click();

  const overflow = await page.evaluate(() => {
    const scroller = document.querySelector("#ww-app-main .overflow-y-auto");
    return {
      document: document.documentElement.scrollWidth > window.innerWidth,
      content: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : false,
    };
  });
  expect(overflow.document).toBe(false);
  expect(overflow.content).toBe(false);
});
