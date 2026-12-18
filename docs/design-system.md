# 设计系统约定

## 技术边界

项目保留 Vue 3 + Vite + TypeScript + Tailwind CSS + Naive UI + CodeMirror 6。
Naive UI 提供成熟的键盘交互、浮层定位和复杂控件；Tailwind 负责布局与业务界面；
CodeMirror 只负责编辑、语法解析与对比视图，查找替换等业务交互由项目适配层封装。
不要为了统一视觉而整体替换 UI 框架。

## 样式来源

1. **基础色与语义色**：`src/index.css` 中的 CSS 变量和 Tailwind `@theme inline`。
2. **Naive UI 全局主题**：`src/lib/naiveTheme.ts`，由 `App.vue` 的
   `NConfigProvider` 统一注入。
3. **通用控件外形**：`src/components/ui/` 下的薄封装。
4. **业务布局**：业务组件中的 Tailwind 原子类。

不要在业务组件中新增硬编码颜色；需要新语义色时先补 CSS 变量，再通过
`bg-*` / `text-*` / `border-*` 使用。

## 工作台导航

- 左侧 `48px` 工作台栏固定展示品牌、应用入口与底部全局入口；应用入口由工作台注册表生成，当前为「文字处理」「随机工具」与「日程任务」。
- 竖排品牌文字与下方应用导航分隔线保留 `12px` 间距，避免标题紧贴横线。
- 应用入口使用 `32px` 按钮与 `18px` 图标，悬停/聚焦显示向右 tooltip；当前项使用 `bg-accent` 底色、左侧 `2px` 主色指示条与 `aria-current="page"`，所有应用共用同一套明暗主题与主色。
- 工作台外壳的主区域名称来自当前路由 meta，页面标题随应用切换更新；保持 `#ww-app-main` 跳转链接与可见焦点环。
- 窄屏下左侧工作台栏保持 `48px` 宽度，不额外挤占编辑区域。

## 随机工具界面

- 四个工具名称统一为四个汉字：`随机转盘`、`随机数字`、`随机抽签`、`洗牌分组`；路由分别为 `/random/wheel`、`/random/numbers`、`/random/pick`、`/random/shuffle`。
- 应用头栏保持 `36px` 高度、底边线与 `bg-card` 底色，不重复展示应用名；四个工具标签在居中的 `max-w-xl` 分段栏内等宽排布，激活项使用 `bg-background`、通栏顶部 `2px` 主色指示条、主色图标与 `aria-current="page"` 语义；窄屏保持 `86px` 最小标签宽度并横向滚动，激活标签自动滚入视野。
- 工具页采用左右双栏：左侧为输入/配置卡片，右侧为交互舞台/结果与最近结果；`<1024px` 改为纵向堆叠。卡片统一使用 `rounded-lg border-border bg-card p-4`。
- 转盘扇区使用 `--wheel-1`–`--wheel-6` 与 `--wheel-label` 语义变量，不直接写颜色；深色主题扇区相对卡片背景与白色标签保持至少 3:1 / 4.5:1 对比度；扇区标签在 8 项以内 `14px`、12 项以内 `13px`、18 项以内 `11px`、更多时 `10px`，超长标签按项数截断，单项选项绘制完整圆形扇区。
- 随机结果必须放在 `aria-live="polite"` 区域，输入有可见标签，按钮状态使用 `aria-pressed`；`prefers-reduced-motion` 下跳过转动动画。每页最近结果最多展示 6 条，可单独清空。
- 随机工具列表边界：转盘 `2–24` 项、抽签与洗牌最多 `200` 项、随机数字使用安全整数且区间跨度需可安全计算；超限时显示错误并保留上次有效输入，不静默截断。长名称结果在窄屏自动换行。
- 状态栏在随机工具应用显示当前工具名而非文字工作区信息；命令面板按当前应用过滤专属命令；文字文件入口仅文字处理应用显示。

## 日程任务界面

- 页面使用 `max-w-6xl` 居中布局：顶部为标题与「今日日程 / 待办任务」统计；`lg`（1024px）以上左右双栏，左栏为月历与当日日程，右栏为任务清单；`<1024px` 纵向堆叠。
- 月历固定 6 行 × 7 列、周一开头；选中日期使用主色边框与 `bg-accent` 底色，今天使用完整主色描边与 `aria-current="date"`，跨月日期使用 `text-muted-foreground` 保持可读对比度；有日程的日期在窄屏显示最多 2 个圆点，`sm` 以上显示最多 3 个主色圆点与 `+N` 提示，按钮 `aria-label` 包含日期与日程数量。月历使用 roving tabindex，仅选中日进入 Tab 顺序，方向键移动日期、Home/End 跳到本周首尾。
- 月历切换按钮使用 `28px` 图标按钮与 tooltip；卡片、输入框、按钮与弹窗沿用既有 `rounded-lg border-border bg-card p-4`、28px 控件与确认删除规范。
- 日程与任务的新增/编辑表单内嵌于卡片，卡片内使用 `rounded-lg border-border bg-background p-3`；窄屏表单单列堆叠，截止日期输入保持完整宽度。字段使用 12px 可见标签与 `aria-label`，校验错误使用 `role="alert"` 并随输入清除；打开编辑时聚焦标题输入，取消/保存后恢复触发按钮焦点，删除或筛选导致条目移除时聚焦下一可用控件。
- 任务完成状态使用可聚焦的 `role="checkbox"` 按钮并同步 `aria-checked`，未完成态使用 `border-muted-foreground` 高对比边界且仅完成时显示勾选图标；优先级使用 `border-destructive/30 text-destructive`（高）、`bg-accent text-accent-foreground`（中）、`bg-muted text-secondary-foreground/75`（低），逾期未完成任务使用同高优先级警示样式；已完成任务标题使用删除线与弱化色。
- 删除确认等弹窗描述使用可断行文本，连续长标题不得撑出横向滚动；跨午夜时“今天/逾期”状态由 `useTodayKey` 自动更新。
- 日程与任务标题、备注在窄屏自动换行；`320px` 视口不产生横向溢出；单条数据上限为 1000 条日程与 2000 个任务，标题 120 字、日程备注 1000 字。

## 编辑器主题

- CodeMirror 背景、正文、行号、当前行、选区和光标使用独立的 `--editor-background` /
  `--editor-foreground` / `--editor-gutter-background` / `--editor-gutter-foreground` /
  `--editor-gutter-active-foreground` / `--editor-active-line` / `--editor-selection` 变量。
  深色编辑区背景采用旧版 Monaco 的 `#1E1E1E` 层级（略亮于应用近黑底色），正文为 `#D4D4D4`，
  当前行为 `#282828`，避免近黑背景与纯白文字造成压抑感。
- 行号字号约为正文的 85%，下限 10px 且不超过正文（默认 14px 正文对应 12px 行号），与正文基线垂直居中；
  行号区不画竖向分隔线，并通过左右内边距与最小宽度留出呼吸感。
- 语法高亮通过 `src/index.css` 的 `--syntax-*` 变量与 `.ww-tok-*` 类实现，分别为 `:root` 和 `.dark`
  提供值；新增 token 先补语义变量，不在组件里硬编码颜色。
- 查找高亮使用 `.ww-find-match` / `.ww-find-current`，颜色由 `--find-match` / `--find-current` /
  `--find-current-ring` 在明暗主题中分别定义；当前行、查找匹配与选区通过独立图层从底到顶叠放，
  当前项描边位于文字上层，确保选区始终可见且不被当前行或查找底色遮挡。当前行、选区与查找高亮
  使用不透明语义底色，正文和所有语法 token 在普通、当前行、选区、查找匹配与当前匹配状态下均保持
  至少 4.5:1 对比度；对比弹窗的 MergeView 共用同一代码字体、边框、主题背景和滚动条样式。

设置页等重复出现的“卡片 + 标题 + 右侧动作”结构使用
`components/ui/section-card.vue`，不要在业务组件里重复拼接同类卡片。
设置页内容按 `views/settings/` 下的外观、关于、数据管理、本地存储四张卡片拆分；
规则与模板管理弹窗共用 `components/shared/ManagerDialogFrame.vue`，统一导入/导出、
删除确认和弹窗内容宽度。

状态栏中的多标签页提示与离线提示都使用 10–11px 非交互元数据样式，
与保存状态保持同一行优先级，不引入新的强调色。

## 控件尺寸

- 输入框、普通按钮、选择器触发器：高度 `28px`。
- 控件字号：`12px`。
- 原生日期与时间类输入使用浏览器自带占位，不叠加 Naive 的默认“请输入”浮层。
- 图标与文字间距：默认 `6px`；设置页操作按钮通过
  `.ww-settings-actions .n-button__content` 统一。
- 图标按钮尺寸：`28px`（`icon-sm`）或 `36px`（`icon`）。
- `10px` / `11px` 仅用于非交互元数据，不用于可点击控件。

## Naive UI 使用规则

- 复杂浮层、选择器、输入和对话框优先使用 Naive UI，不自行重写焦点陷阱。
- 同类控件优先走 `components/ui` 封装；业务组件不要重复拼装一套按钮/输入框。
- 描边或幽灵形态的危险文本按钮使用 `tone="destructive"`；只写 `text-destructive`
  会被 Naive 按钮的内联 `--n-text-color` 覆盖，实际仍显示为灰色。
- 需要覆盖 Naive 内部结构时，优先增加全局 `themeOverrides`；CSS 覆盖统一加
  `ww-` 前缀并说明原因，避免无注释的 `.n-*` 选择器。
- Naive 运行时注入的无层样式优先于 Tailwind 的 `@layer utilities`；在 `Button`
  等 Naive 封装上传入 `mt-*` / `w-full` 等布局工具类若被覆盖，改用 `!mt-4` /
  `!w-full` 等 important 工具类，或把间距放到外层普通容器。
- `NSelect` 同时使用 `size="small"` 与 `menu-size="small"`，并补齐
  combobox/listbox/option 语义。

## 响应式与弹窗

- 窄屏弹窗宽度为 `calc(100vw - 2rem)`，左右至少保留 `16px`。
- 设置页在 `md` 以上双栏，窄屏单栏；数据管理按钮在 `sm` 以上双列。
- 编辑器在 `<1024px` 纵向堆叠，不隐藏关键操作。
- 全局 toast 与 PWA 更新提示使用 `z-index: 2100`，高于 `NModal`；否则设置弹窗里的
  “检查更新”、导入导出反馈会被遮罩挡住。

## 验证

- 组件单测覆盖交互、键盘语义和主题配置。
- Playwright 覆盖设置页窄屏边距、按钮间距、明暗主题、编辑器语法色对比度、字号边界与对比视图主题联动、随机工具四路由与四工具交互、日程任务月历与任务交互、刷新恢复、横向溢出。
- 涉及颜色或间距的改动，同时检查 `prefers-color-scheme` 跟随状态。
