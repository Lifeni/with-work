# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号沿用现有的 `100.X.Y` 产品版本线。

## [Unreleased]

## [100.4.0] - 2026-12-16

### Changed

- 编辑器内核由 Monaco 迁移至 CodeMirror 6，保留双栏编辑、跨工作区独立撤销历史、查找替换、语法高亮与只读 MergeView 对比，并移除 Monaco 运行时与 worker。
- 保留文档原有换行符（含 LF/CRLF/CR 并归一化混合换行），修复 CRLF 下查找与全部替换不一致；补齐中文 IME 组合输入、触屏输入、可访问名称、物理键位快捷键、Tab 四空格缩进、Esc 临时退出焦点与 Ctrl/Cmd+Shift+Z 重做。
- 编辑器产物约 272KB gzip，PWA 预缓存降至 20 项 / 1.9MB；完成 4.6MB 大文档输入、查找与自动保存烟测。
- 更新 `@fontsource/inter`、ESLint、jsdom、Prettier、typescript-eslint 与 Vite 到兼容小版本；TypeScript 7 因 typescript-eslint peer 上限暂不跟进。

## [100.3.2] - 2026-12-16

### Changed

- 工具执行改为显式成功/错误结果，无效自定义正则不再覆盖编辑器内容。
- 备份导入会重建 Monaco Model 并解除工作区文件绑定，避免旧内容、旧撤销栈或旧句柄串入新数据。
- 统一规则/模板覆盖导入确认、正则校验、排序与焦点恢复行为。
- Monaco 改为编辑器核心加按需语言 contribution，并减少 PWA 预缓存体积。
- 提取 JSON 导入与指针缩放的公共逻辑，优化模板分组与启动加载壳。

### Fixed

- 修复“全部替换”在超过 10000 个匹配时静默截断的问题。
- 修复暂存区快捷排序忽略开头匹配、零匹配仍改写文本的问题。
- 修复语言识别仅在首次创建 Model 时执行的问题。
- 修复工作区默认命名重复、暂存条目编辑焦点丢失、窄屏布局和通知层重叠问题。

## [100.3.1] - 2026-12-12

### Changed

- 更新常规依赖、升级 pnpm 12.29.0，并通过兼容性 override 清零开发链审计告警。
- 统一 JSON 导入的大小检查、读取错误处理与逐项结构校验。

### Fixed

- 暂存区、规则、排序模板和文本模板导入不再静默接受损坏条目。
- 剪贴板写入失败时不再误报“已复制”。

### 文档

- 补充项目卡、安全边界与仓库内版本记录。

## [100.3.0] - 2026-11-21

### Added

- 增加系统文件打开与写回、最近文件、命令面板和多标签页覆盖提醒。
- 增加文本模板独立管理、排序模板与替换规则导入导出。
- 增加 PWA 安装入口、手动更新检查和离线状态提示。

### Changed

- 重构编辑器、设置、暂存区与管理弹窗结构，查找替换和列表工具拆分到独立组件。
- 持久化升级为 IndexedDB 主存储与 localStorage 同步镜像，状态栏跟随真实落盘结果。
- 完善窄屏设置、Monaco 主题联动、控件密度和工具栏自定义。
- 统一 README、设计系统、架构说明、截图和发布配置。

### Fixed

- 补齐工作区标签、弹窗、下拉菜单、分隔条和动态状态的键盘与读屏交互。
- 修复多工作区撤销历史、文件写回目标、持久化迁移和 PWA 更新链路中的边界问题。

[Unreleased]: https://github.com/Lifeni/with-work/compare/v100.4.0...HEAD
[100.4.0]: https://github.com/Lifeni/with-work/releases/tag/v100.4.0
[100.3.2]: https://github.com/Lifeni/with-work/releases/tag/v100.3.2
[100.3.1]: https://github.com/Lifeni/with-work/releases/tag/v100.3.1
[100.3.0]: https://github.com/Lifeni/with-work/releases/tag/v100.3.0
