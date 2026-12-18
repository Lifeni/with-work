# 架构说明

> 本文档描述 with-work 的目录结构与演进方向。产品演进时请同步更新本文档。

## 技术选型

| 领域     | 选择                                       | 理由                                                                                          |
| -------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| 前端框架 | Vue 3 + Vite 8                             | SPA 纯静态，Vercel 部署与 PWA 离线                                                            |
| 路由     | Vue Router 5（history 模式）               | 工作台应用与工作区 URL、路由守卫、懒加载、前进后退与页面标题同步                              |
| 语言     | TypeScript（strict）                       | 类型安全，适合长期维护与开源协作                                                              |
| 样式     | Tailwind CSS v4（CSS-first）               | 原子类 + 主题变量（oklch），深色模式通过 `.dark` 类切换                                       |
| UI 组件  | Naive UI（n-config-provider 主题联动）     | 组件齐全、内置暗色主题；主色 themeOverrides 对齐品牌色；布局继续使用 Tailwind                 |
| 图标     | @vicons/tabler（xicons）                   | tabler 线性图标集，按需 tree-shaking，与 Naive 同作者                                         |
| 编辑器   | CodeMirror 6（state/view/commands/语言包） | 模块化编辑器内核：查找高亮、语法解析、多光标与 MergeView Diff，体积显著小于原实现             |
| 状态管理 | Pinia + 自定义持久化插件                   | IndexedDB 主存储 + localStorage 同步镜像（key 前缀 `ww:`，兼容旧 Zustand 格式）；写盘防抖合并 |
| 测试     | Vitest + @vue/test-utils + Playwright      | jsdom 单测 + 真实 Chromium E2E；组件测试使用轻量编辑器 mock/stub，真实编辑行为走浏览器验证    |
| 包管理   | pnpm 12（`packageManager` 固定）           | 确定性依赖树（pnpm-lock.yaml），安装快速、节省磁盘                                            |
| 字体     | Inter（@fontsource 自托管）                | 中文字体走系统回退栈（MiSans / HarmonyOS Sans SC / Noto Sans SC），不打包                     |
| 部署     | Vercel                                     | `vercel.json` 配置 framework/build/outputDirectory                                            |

## 构建与离线

- **`pnpm build`**：类型检查 + 生产构建，输出 `dist/`（index.html + assets/），供 Vercel 静态部署；
  启用 PWA（vite-plugin-pwa）提供离线访问与安装能力。
- **PWA 更新**：部署版使用 `registerType: "prompt"` 并由 `PwaUpdatePrompt` 手动注册 Service Worker；
  启动、每小时、页面重新可见与网络恢复时检查更新。新版本就绪后右下角提示「稍后 / 立即更新」，
  确认更新时先执行 `flushPersist()` 保存编辑，再让新 worker 接管并刷新页面。设置页「关于」提供
  手动检查；即使用户点过「稍后」，手动检查也会重新唤起提示。`pnpm verify:pwa-update` 连续构建两次，
  用 Chromium 验证启动提示、设置页手动检查、关闭后召回与“立即更新”接管。
- **PWA 安装与离线**：`lib/pwaInstall.ts` 捕获 `beforeinstallprompt`，设置页提供「安装应用」；
  状态栏监听在线状态并显示离线提示。
- **多标签页提示**：`lib/multiTab.ts` 通过 BroadcastChannel 发送 hello/heartbeat/leave，状态栏提示
  其他活动标签页数量；仅提醒，不做跨标签状态合并。
- **CodeMirror 按需加载**：只引入 `state` / `view` / `commands` / `search` / `merge` 与实际识别的语言包
  （JSON、JavaScript/TypeScript、HTML、CSS、Markdown、Python、XML、SQL、YAML、Shell）；语法解析在页面内完成，
  不再需要独立语言服务 worker。主界面仍通过异步组件加载编辑器，避免语法包阻塞应用壳首屏。
- **图标**：`pnpm icons` 从 `src/assets/favicon.svg` 生成 `public/` 下的 PWA 图标
  （192/512、maskable）与 `favicon.ico`（scripts/icons.mjs，png-to-ico + sharp）。
- **SPA 路由**：Vue Router 使用 history 模式；`vercel.json` 配置回退到 `/index.html`，PWA `navigateFallback` 覆盖离线直达，保证 `/editor/:workspaceId`、`/random/...` 与 `/schedule` 刷新可用。

## 构建注入

- `vite.config.ts` 通过 `define` 注入编译期常量（类型声明见 `src/vite-env.d.ts`）：
  - `__BUILD_TIME__`：构建时刻（设置页「关于 → 构建时间」）；
  - `__APP_VERSION__`：应用版本号（取自 `package.json`）。

## 目录职责

| 目录                     | 职责                 | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/App.vue`            | 工作台外壳           | 左侧品牌与应用导航 / `RouterView` + `KeepAlive` 应用出口 / 状态栏 / 设置弹窗 / 全局提示                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/router/`            | 工作台路由           | `createWorkbenchRouter`、路由聚合、history 模式与页面标题同步                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/workbench/`         | 工作台应用注册表     | `WORKBENCH_APPS` 应用元数据、图标、入口路径与路由；当前注册文字处理、随机工具与日程任务应用                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/apps/text/`         | 文字处理应用         | `TextApp.vue` 应用壳、`route.ts` 工作区路由守卫与 `activeId` ↔ URL 同步                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/apps/random/`       | 随机工具应用         | `RandomApp.vue` 应用壳与工具标签栏、`route.ts` 子路由、`tools.ts` 四字工具定义、`views/` 四个工具、`components/` 转盘与历史                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/apps/schedule/`     | 日程任务应用         | `ScheduleApp.vue` 单页布局、`route.ts` `/schedule` 路由、`components/MonthCalendar.vue` 月历、`EventAgenda.vue` 当日日程与 `TaskPanel.vue` 任务清单                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/views/editor/`      | 编辑器视图           | `EditorView.vue`（双栏 + 中间操作栏/提取差异 + 底部悬浮工具栏，窄屏纵向堆叠）、`FindReplacePanel.vue`（工具栏壳）、`FindReplaceBar.vue` / `ListToolsControls.vue`（查找替换与列表工具）、`editorToolbarGroups.ts`、`useFileActions.ts`（保存/另存为）、对比弹窗                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/views/settings/`    | 设置内容             | `SettingsView.vue` 壳与 `AppearanceSettings` / `AboutSettings` / `DataManagementSettings` / `StorageInfoSettings` 四张卡片，由 `SettingsDialog` 以弹窗形式承载                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/components/ui/`     | 无业务语义的基础组件 | Button、TooltipIconButton、Dialog、DropdownMenu/NDropdown、Badge（Naive UI 薄封装）；Input、Textarea 封装 Naive n-input；Toggle 基于 NButton；SectionCard 统一设置页卡片结构；`dropdown.ts` 统一补齐菜单 ARIA 与键盘焦点                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/components/shared/` | 业务共享组件         | TitleBar（工作区标签与右键菜单）、StagingPanel（暂存区壳）、`staging/`（条目与模板面板）、FloatingEditorToolbar、ToolbarVisibilityMenu、CommandPalette、FileMenu、RecentFilesDialog、PwaUpdatePrompt、SettingsDialog、ManagerDialogFrame（规则/模板管理公共框架）、RulesDialog、TemplatesDialog、TextTemplatesDialog、ToolDialog、StatusBar、ToolsRail、ToastViewport、ConfirmDialog、CodeMirrorEditor、DiffEditor                                                                                                                                                                                                                                                               |
| `src/stores/`            | Pinia stores         | workspace / staging / rules / templates / textTemplates / random / schedule / settings（持久化），ui / status / toast（瞬时）；`persist.ts` 为持久化插件（防抖写盘 + `flushPersist`）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/tools/`             | 全局工具注册表       | `registry.ts` + 悬浮工具栏入口；工具为纯函数，新增只需追加一条                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/lib/`               | 纯函数与桥接         | `split.ts`、`join.ts`、`sort.ts`、`replace.ts`、`extractDifferences.ts`、`random.ts`、`randomState.ts`、`schedule.ts`、`scheduleState.ts`、`backup.ts`、`importValidation.ts`、`defaultData.ts`、`transfer.ts`、`fileImport.ts`、`fileAccess.ts`、`fileWorkspace.ts`、`recentFiles.ts`、`persistenceDb.ts`、`storageInfo.ts`、`multiTab.ts`、`pwaUpdate.ts`、`pwaUpdateService.ts`、`pwaInstall.ts`、`workspaceDocuments.ts`、`workspaceMigration.ts`、`settingsMigration.ts`、`detect.ts`、`editorFontFamily.ts`、`theme.ts`、`naiveTheme.ts`、`editor/`（通用接口、快捷键映射、CodeMirror 适配层）、`applyTool.ts`、`editorBridge.ts`、`storageKeys.ts`、`drag.ts`、`utils.ts` |
| `e2e/`                   | 真实浏览器测试       | Playwright：CodeMirror 输入与快捷键、语法高亮、跨工作区撤销历史、查找高亮与替换、MergeView 对比、工作区 ID URL 刷新与前进后退、随机工具四路由与四工具交互、日程任务月历/日程/任务/刷新恢复、命令面板、文件拖入、剪贴板粘贴、右栏写回、刷新恢复、设置页窄屏边距与按钮间距                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/hooks/`             | 自定义 composables   | `useDebounce`、`useCardDrag`、`useJsonFileImport`、`usePointerResize`、`useTodayKey`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/test/`              | 测试基础设施         | `mockEditor.ts`（通用编辑器/文档 mock）、`stubs.ts`（CodeMirrorEditor/DiffEditor 组件替身）、`resetStores.ts`、`setup.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/types/`             | 全局类型定义         | Workspace、ReplaceRule、SortTemplate、TextTemplate、RandomState、ScheduleState、BackupData、ThemeMode 等                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/assets/`            | 静态资源             | `favicon.svg`（品牌 Logo 源文件，模块导入；构建时交给 Vite 处理哈希与缓存）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `scripts/`               | 构建辅助脚本         | `icons.mjs`（PWA 图标与 favicon.ico 生成）、`find-chromium.mjs`（Playwright 浏览器发现）、`verify-pwa-update.mjs`（双版本更新验证）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## 关键机制

### 工作台与路由

- `App.vue` 只保留工作台外壳：品牌栏、应用入口、状态栏、设置弹窗、命令面板、PWA 提示与 `RouterView`；应用内容通过 `KeepAlive` 保持状态，切换时不重建外壳。
- `src/workbench/apps.ts` 是工作台应用注册表，保存应用 ID、名称、描述、图标、入口路径与路由记录；左侧应用入口、路由与页面标题都从注册表派生。当前包含「文字处理」「随机工具」与「日程任务」三个应用。
- 文字处理应用路由为 `/editor/:workspaceId?`。全局 `beforeEach` 调用注册表中的应用守卫，保证至少存在一个工作区：缺少或无效的工作区 ID（包括同一路由记录内的参数更新）会用 `replace` 重定向到当前/首个有效工作区的规范 URL；`/` 与未知路径回落到默认应用。
- `TextApp.vue` 负责 `activeId` ↔ 路由参数双向同步：点击工作区标签、新建/删除/导入工作区或切换工作区时更新 URL；刷新、直达链接与浏览器前进后退时按 URL 的工作区 ID 恢复当前工作区。随机工具根路径为 `/random`，默认重定向到 `/random/wheel`，四个子工具为 `/random/wheel`、`/random/numbers`、`/random/pick`、`/random/shuffle`，未知子路径回落到转盘。日程任务为单页路由 `/schedule`。页面标题由路由 `meta.appName` 更新，左侧应用入口以 `aria-current="page"` 标记当前应用。
- 应用私有 UI（`TitleBar.vue`、`StagingPanel.vue` 与 `EditorView.vue` 组成的文字处理布局）位于 `src/apps/text/TextApp.vue` 内，全局外壳不依赖文本工作区 store。
- 壳层按当前应用上下文适配：状态栏在文字应用显示工作区名称/统计/绑定文件，在随机应用显示当前工具名，在日程任务应用显示日程数量与待办任务数量；命令面板始终提供四个随机工具与应用切换，文字应用额外提供工作区、文本工具、最近文件与文件绑定命令；打开文件入口仅文字处理应用显示。全局保存状态、离线提示与多标签页提醒对所有应用通用。

### 随机工具

- `src/apps/random/tools.ts` 统一定义四个四字工具：`随机转盘`、`随机数字`、`随机抽签`、`洗牌分组`。
- `lib/random.ts` 负责公平随机：`crypto.getRandomValues` 生成 53 位随机数，按区间拒绝采样避免取模偏差；洗牌使用 Fisher–Yates；分组先洗牌再轮转分配，保证各组人数相差不超过 1。
- `stores/random.ts` 保存每个工具的输入/配置、已抽项目、恢复修订号和最近 50 条过滤历史（每个工具界面显示最近 6 条）；`lib/randomState.ts` 负责默认值、去重校验与历史截断，并统一导出限制常量：转盘 2–24 项（`RANDOM_WHEEL_OPTION_LIMIT`）、抽签与洗牌 200 项（`RANDOM_LIST_LIMIT`）、随机数字使用 `Number.MIN_SAFE_INTEGER`～`Number.MAX_SAFE_INTEGER` 安全整数范围。超限草稿只在界面提示错误并禁用操作，不覆盖上次有效状态。`PERSIST_KEYS.random` 写入 `ww:random`，备份格式 v7 同步包含随机工具状态；导入恢复时各视图同步输入草稿、重算可用盘面并清除旧瞬时结果。
- 转盘用 SVG 绘制扇区，扇区颜色来自浅/深色 `--wheel-*` 语义变量；结果在动画前已确定，`prefers-reduced-motion` 下跳过动画直接展示，动画期间锁定输入、配置与操作按钮。所有结果区使用 `aria-live="polite"`，控件与按钮有明确名称，长名称结果允许换行；窄屏在 1024px 以下由双栏切换为纵向堆叠。`RandomApp.vue` 通过内层 `KeepAlive` 保留各工具完整结果并重置工具页滚动位置，`App.vue` 的外层 `KeepAlive` 保留应用状态；两处路由视图均不使用会引入隐式 `key: 0` 的 `v-if`。

### 日程任务

- `src/apps/schedule/ScheduleApp.vue` 为单页布局：顶部展示标题与「今日日程 / 待办任务」统计；`lg`（1024px）以上左侧为月历与选中日期日程，右侧为任务清单，窄屏纵向堆叠。
- `lib/schedule.ts` 提供本地 `YYYY-MM-DD` 日期键、日历 6×7（周一开始）生成、按月平移时夹紧日期、`HH:mm` 时间校验、时间段格式化、日程/任务排序与逾期判断等纯函数，并通过安全本地日期构造兼容 `0001`–`0099` 年；`0001`–`9999` 年范围外的跨月格输出空白占位，不生成五位年份键；`hooks/useTodayKey.ts` 在跨午夜、窗口聚焦或标签页恢复可见时刷新今天与逾期状态。
- `components/MonthCalendar.vue` 支持上/下月与回到今天；有日程的日期在窄屏显示最多 2 个圆点、`sm` 以上显示最多 3 个圆点与 `+N` 提示，日期按钮的 `aria-label` 包含日期与日程数，选中日期使用 `aria-pressed`、今天使用 `aria-current="date"` 与完整主色边框；日历采用 roving tabindex，方向键移动日期、Home/End 跳到本周首尾。
- `components/EventAgenda.vue` 按时间列出选中日期日程，支持内嵌表单新增/编辑（标题、日期、开始/结束时间、备注）、校验时间先后与确认删除；`components/TaskPanel.vue` 支持快速新增、截止日期、优先级、`role="checkbox"` 完成切换、全部/待办/已完成筛选、编辑与确认删除。两者表单均有可见标签，打开编辑时聚焦标题，取消/保存后回到触发按钮，删除或筛选导致条目移除时把焦点交给下一可用控件，输入变化会清除旧校验错误。
- `lib/scheduleState.ts` 归一化日程与任务：丢弃无标题或无效日期的日程，清理非法时间与结束早于开始的时间段，无效任务截止日期回落为空，优先级回落 `medium`，重复 ID 生成唯一回退 ID；上限为 1000 条日程、2000 个任务、标题 120 字、备注 1000 字。`stores/schedule.ts` 持久化到 `ww:schedule`，整体恢复时递增 `restoreRevision`；备份格式 v7 同步包含日程任务。

### 工作区与撤销历史

- 每个工作区持有独立的左右两个 `EditorDocument`（`lib/workspaceDocuments.ts` 模块级缓存，内部保存 CodeMirror `EditorState`）。
- 切换工作区时编辑器实例复用，仅通过 `setDocument` 换绑文档 → 撤销/重做历史、选区与光标位置按工作区独立保留。
- 备份整体替换工作区时递增 `replaceGeneration`，编辑器先卸载并销毁全部旧文档，再按导入内容重建，
  防止相同工作区 ID 复用导入前的撤销历史。
- 文档内容变化后防抖 350ms 重新执行语言识别并局部重配置语言扩展，空白工作区粘贴或拖入 JSON/代码后也会更新语法高亮。
- 文档保留初始内容的首个换行符（LF/CRLF/CR），混合换行符统一为该样式；store 写入与外部批量编辑
  （工具、替换、拖入等）都会统一转换为该换行符，避免本地文件写回时被静默改写为 LF。
- store ↔ 文档双向同步：编辑内容经文档内容变化事件写回 store（自动持久化）；
  store 内容变化（交换/互传/导入等）经 `watch` 以 `executeEdits("ww-sync")` 写回文档（保留可撤销性）。
  同步时校验编辑器当前文档与目标工作区文档的引用一致，避免换绑滞后窗口内串写；
  内容变化事件携带 `EditorDocument` 引用，按 `findWorkspaceIdByDocument(document)` 写入文档真正归属的工作区。
- 无工作区时（文字处理应用自动新建）清空编辑器引用，避免对已释放实例调用 `setDocument` 崩溃。

### 编辑器快捷键

- 多光标：`Ctrl/Cmd+D` 选择下一处相同文本、`Ctrl/Cmd+Shift+L` 选择全部相同文本、
  `Ctrl/Cmd+F2` 从光标处选择当前词全部出现、`Alt/Option+点击` 追加光标、
  `Ctrl/Cmd+Alt+↑/↓` 上下追加光标；多选区可直接输入、替换或撤销。
- 行编辑：`Alt+↑/↓` 移动行、`Shift+Alt+↑/↓` 复制行、`Ctrl/Cmd+Enter` 下方插空行、
  `Ctrl/Cmd+Shift+Enter` 上方插空行、`Ctrl/Cmd+/` 切换注释、`Tab/Shift+Tab` 按 4 空格缩进与反缩进。
- 应用命令：`Ctrl/Cmd+F` / `Ctrl/Cmd+H` 聚焦查找替换、`Ctrl/Cmd+S` 保存、
  `Ctrl/Cmd+Shift+S` 另存为、`Ctrl/Cmd+K` / `Ctrl/Cmd+Shift+P` 打开命令面板。
- 自定义快捷键优先按物理键位匹配，兼容非拉丁键盘布局。

### 查找替换面板（FindReplacePanel）

- 五个功能一体：**查找**（正则/大小写/计数/高亮）、**替换**（全部替换 + 规则下拉 + 规则管理）、
  **分割**（按分隔符把一行拆成多行）、**组合**（把多行按同一分隔符拼成一行，即 `lib/join.ts`）、
  **排序**（升序/降序/按排序模板）。
- 宽屏命令栏保持单行，窄屏自动换行避免功能被横向裁切；中等宽度收起动作文字并保留图标与 tooltip，
  宽屏恢复文字。查找/替换输入框可伸缩，不再使用固定大宽度。
- 分隔符选择按钮与分割/组合按钮保持同一紧凑分组，但各自是独立按钮并保留间距：下拉按钮展示当前分隔符，
  分割和组合保持为直接动作；替换规则和排序模板使用可筛选 `NSelect`，并补齐 combobox/listbox/option 语义。
- 输入、按钮与菜单项统一为 12px；输入、文本域、选择器、数字输入显式启用 Naive `bordered`，普通按钮有边框、
  ghost/text 型按钮无边框。选择器视觉尺寸与 `menu-size` 均为 small，普通下拉、选择菜单和自定义工具栏菜单
  分别通过 `ww-menu-text` / `ww-select-menu` 复用同一字体；菜单圆角、阴影和控件行高沿用 Naive 默认令牌。
  等宽字体只用于正则、代码和计数等数据角色，10px / 11px 只用于非交互元数据。
- CodeMirror 的编码字体会保留用户设置值，并在展示层追加项目中文回退；左右编辑器与对比弹窗共用同一解析后的字体栈，
  避免中文被终端样式的 `monospace` 先行截走。中文回退不写回设置或备份数据。
- 分割与组合共用同一个分隔符下拉（`lib/split.ts` 的 `DELIMITER_LITERALS` 是字面量唯一来源）；
  自定义正则模式下，组合取它在文本中匹配到的字面量，匹配不到或只匹配到空串时如实报错。
- 排序支持**开头匹配**（前缀匹配）：模板可自带 `prefixMatch` 属性，工具栏开关可临时开启；
  全部不匹配时提示且不清空内容，部分匹配时匹配项按模板顺序排列，未匹配项保留在末尾。
- 全部作用于当前聚焦编辑器（高亮边框者）；替换、分割、组合与排序都原地生效；
  分割与组合共用「取输入（选区优先）→ 计算 → 原地写回」流程，空输入会提示且不清空编辑器。
- 查找高亮通过 `EditorDecorationsCollection` 写入 CodeMirror 状态字段，并由 `cm-ww-findLayer` 背景图层绘制
  （`.ww-find-match` / `.ww-find-current`，颜色由 `--find-*` 变量控制）；当前项描边位于独立上层，
  当前行、查找背景、选区、正文按从底到顶叠放，因此选区不会被高亮底色遮挡。替换当前与全部替换仍使用同一套
  `findMatches` / `executeEdits` 流程，因此可用 Ctrl+Z 整批撤销。
- 替换规则（`stores/rules.ts`）与排序模板（`stores/templates.ts`）可导入/导出。
- 悬浮工具栏提供行排序、删除空行、去除空格和 Tab、大小写转换等文本工具；
  去除空格和 Tab 会删除选区或全文中的横向空白字符并保留换行。
- 顶部和悬浮工具栏均有基于 `NPopover + NCheckboxGroup` 的自定义入口，可逐项控制显示；选择写入设置并进入备份。
  `NDropdown` 的菜单与菜单项由 `components/ui/dropdown.ts` 补齐 ARIA，支持方向键、Enter、Esc 和焦点恢复；
  工具按钮右键或 Shift+F10 菜单支持运行、打开配置和从工具栏隐藏。

### 工作区标签右键

- 标签页右键使用 `NDropdown` 的 manual 定位（`x/y`），支持重命名、关闭、关闭其他和关闭右侧。
- 关闭一个或多个有内容工作区前统一走确认；关闭其他/右侧会以右键目标为基准。
- 标签使用 tablist / roving tabindex，支持左右方向键、Home、End；右键菜单可用 ContextMenu 或 Shift+F10 打开。

### 暂存区（StagingPanel）

- 编辑器左侧面板，宽度可拖动调节（记忆于设置）；窄屏自动收起，通过顶栏左侧按钮开关，
  折叠入口在顶栏左侧（宽屏）与面板标题前（窄屏抽屉模式）。
- 壳组件负责尺寸拖拽与布局；`components/shared/staging/StagingEntries.vue` 管暂存条目，
  `StagingTemplatePanel.vue` 管文本模板、排序模板和替换规则，公共 pointer 拖拽在 `hooks/useCardDrag.ts`。
- 四个模块：全局暂存区（文本条目）、文本模板、排序模板、替换规则，均支持双击编辑、分组、导入/导出。
- 拖拽交互为自绘 pointer 拖拽（绕开原生 draggable 的启动判定不稳定问题）：
  卡片按住拖动，拖到编辑器上方高亮落点，松开后文本条目/模板插入落点纯文本、替换规则按规则替换全文（可撤销）；
  未拖出卡片即松开视为点击，双击编辑/按钮不受影响。
- 每种卡片都有不依赖拖拽的按钮替代路径：文本模板可插入，排序模板和替换规则可应用，条目可复制或导入左右侧。
- 面板宽度与模板区高度使用 `role=separator`，方向键可调节；窄屏抽屉支持 Esc 收起并恢复焦点。

### 无障碍与键盘

- `App.vue` 提供页面 h1 与「跳到工作区」链接；工作台应用导航使用 `nav` + `aria-current="page"`，主区域名称来自当前路由 `meta.mainLabel`；主编辑器、工具栏和暂存区均有可访问名称。
- 左右编辑器通过 `EditorView.contentAttributes` 暴露「左侧编辑器」「右侧编辑器」名称，对比视图分别暴露「原文」「修改后」。
- 编辑器支持 Tab/Shift+Tab 按 4 空格缩进与反缩进；按 Esc 后 2 秒内 Tab 可临时移出焦点并按正常顺序浏览页面。
- 自定义快捷键优先按 `event.code` 的物理键位匹配（兼容非拉丁键盘布局），无 `code` 的合成事件回退 `event.key`。
- 纯图标按钮保留 `aria-label` 与 tooltip；标准关闭 X 只保留 `aria-label`。图标按钮点击区域不小于 24×24px。
- 表单输入通过 Naive `input-props` 将名称传到原生 input/textarea；查找错误使用 `role=alert`，
  toast 与自动保存状态使用 polite live region，动态状态不会打断当前朗读。
- 对话框由 `NModal` 管理焦点陷阱与 Esc，自绘卡片暴露 `role=dialog` / `aria-modal` 与标题。
- 所有可聚焦控件有统一 `:focus-visible` 焦点环；`prefers-reduced-motion` 下压缩动画与过渡时长。

### 数据流

- 存储键集中在 `lib/storageKeys.ts`（`PERSIST_KEYS` / `SEEDED_KEY` / `ALL_STORAGE_KEYS`），
  持久化插件与「清空数据」共用同一份清单，避免漏删某个键。
- 编辑器内容 → `workspaceStore.setLeft/Right` → 持久化插件 → IndexedDB 主存储 + localStorage 镜像。
  启动时 `hydratePersistence()` 先比较 IndexedDB 的 `updatedAt` 与 `ww:persist-meta` 镜像时间，
  将较新数据回填 localStorage，并顺带完成旧 localStorage 数据到 IndexedDB 的首次迁移。
  写盘经 250ms 防抖合并（编辑大文档时不至于每次按键都序列化全部工作区）；工作区 JSON 超过 512KB
  时镜像自动压缩，状态栏展示真实写盘状态；两层至少一层成功即视为已保存。
  页面隐藏 / 关闭时用 `flushPersist()` 立即写镜像并等待 IndexedDB；`clearAllStoredData()`
  会先取消待写任务、等待在途事务结束，再清空两层存储，防止旧内容被 flush 写回。
- 暂存区 → `stagingStore` → 拖拽或按钮（`lib/transfer.ts`）分发到编辑器左右侧。
- 本地文本文件 → `lib/fileImport.ts` 读取（上限 20MB）→ 左栏按钮创建同名工作区，或拖入编辑器在落点插入。
  Chromium 系浏览器优先用 `lib/fileAccess.ts` 的系统选择器并保留可写回句柄。IndexedDB 中最近历史
  只保留 8 条，工作区绑定单独存储，因此历史淘汰不会丢失 `Ctrl+S` 的写回目标（`lib/recentFiles.ts`）。
  `FileMenu` 可打开 `RecentFilesDialog` 单条移除历史，移除历史不会解除当前工作区绑定。
  `Ctrl/Cmd+S` 按绑定的栏位写回原文件（焦点在另一栏也不会误覆盖），`Ctrl/Cmd+Shift+S`
  另存为并把当前聚焦栏绑定到新句柄；命令面板可解除当前绑定；状态栏显示绑定文件名；工作区删除后清理失联绑定；
  不支持 File System Access 时回退隐藏 input 与下载。
- 备份 → `lib/backup.ts` 收集全部 store 为 JSON（`app: "with-work"`，`version: 7`）导出/导入；
  导入文件先由 `lib/fileImport.ts` 限制大小并捕获读取异常，再由 `lib/importValidation.ts`
  逐项校验暂存区、规则和模板；任一集合含非法条目时整体拒绝，避免清空或污染现有数据。
  `parseBackup` 兼容 1~7 版本并保留源版本号（迁移判断需要）：补齐缺失字段
  （templates、textTemplates、random、schedule、工具栏显隐设置），工作区经 `lib/workspaceMigration.ts` 归一化——
  旧版单栏 `content` 迁到左栏、`content` 原值保留以便备份往返，
  view/editorMode/language 等废弃字段丢弃。导入时只有 v1/v2 会用备份里的
  `diff` 回填激活工作区的双栏内容；v3+ 的工作区自带 left/right，回填反而会串内容。
  导入确认后会解除当前工作区的文件绑定，避免旧文件句柄写回新导入的内容。
- 清空所有数据会连同内置数据标记 `ww:seeded` 一起清除，因此内置规则与排序模板
  会在下次启动时重新注入；工作区导出（`.txt`）取左栏，双栏时以分隔线拼接。
- 多标签页通过 `lib/multiTab.ts` 的 BroadcastChannel 心跳互相发现，状态栏只提示数量与覆盖风险，
  不自动合并不同标签页的编辑状态。

### 差异去重

- 中间操作栏「提取差异」调用 `lib/extractDifferences.ts`：仅忽略空白行，按原始行内容
  去重后各自移除另一侧也存在的行，保留缩进、行尾空白与原有顺序。
- 结果原地覆盖当前工作区的左右编辑器，不新建或切换工作区；两侧都无独有行时仅提示。

## 测试体系

- Vitest + @vue/test-utils（jsdom），测试文件与被测代码同目录（`*.test.ts`）；
  Playwright 用例位于 `e2e/`，使用独立 Vite server（4173）与 Chromium。
- 需要通用编辑器实例时用 `src/test/mockEditor.ts` 的 `createMockEditor`；渲染含
  `CodeMirrorEditor.vue` / `DiffEditor.vue` 的组件时用 `src/test/stubs.ts` 的替身
  （`vi.mock` 写法参考 `src/App.test.ts`）。
- `src/lib/editor/codemirror.test.ts` 覆盖文档范围、查找选项、换行符保留、语言防抖、撤销重做、主题/字体选项与装饰集合；
  `keybindings.test.ts` 覆盖修饰键精确匹配。
- `src/apps/text/route.test.ts` 覆盖工作区路由守卫、缺失/无效 ID 规范化与默认应用回落；`src/App.test.ts` 覆盖外壳布局、应用入口、页面标题与工作区 URL 同步。
- 新增功能建议配套测试；改动后运行 `pnpm format:check`、`pnpm lint`、`pnpm test`、`pnpm build`；
  涉及编辑器/剪贴板/拖拽/刷新恢复时运行 `pnpm test:e2e`（首次先安装 Chromium）。
- E2E 现在额外覆盖语言高亮、跨工作区撤销历史隔离、查找高亮与替换、MergeView 双侧语言与主题联动、
  工作区 ID URL 的刷新/前进后退、可访问名称、Esc 退出焦点、Tab/Shift+Tab、自定义快捷键、中文 IME 组合输入与触屏输入。
- 修改 PWA 注册、更新提示或缓存策略后运行 `pnpm verify:pwa-update`；脚本会连续构建两次，
  自动寻找本机 Playwright Chromium，验证等待版本、右下角提示与“立即更新”后的接管状态。
- CI（`.github/workflows/ci.yml`）仅在 push tag 时依次执行 `format:check`、`lint`、
  `test`、`build`；E2E 不进入 CI，本地涉及浏览器交互时单独运行 `pnpm test:e2e`。

## 内置数据

- `lib/defaultData.ts` 维护内置替换规则与排序模板（`main.ts` 启动时调用 `seedDefaultData()` 注入）。
  当前内置：替换规则「单书名号替换」、排序模板「山东 16 市」（默认开头匹配）。
- 增量注入：以 `ww:seeded` 记录已注入过的内置 id——新增内置项对老用户可见
  （补入缺失项）、用户删除后不复活、编辑过的不覆盖、下架项（`DEPRECATED_BUILTIN_IDS`）
  自动从用户数据中移除。
