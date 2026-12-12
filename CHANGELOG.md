# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号沿用现有的 `100.X.Y` 产品版本线。

## [Unreleased]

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

[Unreleased]: https://github.com/Lifeni/with-work/compare/v100.3.1...HEAD
[100.3.1]: https://github.com/Lifeni/with-work/releases/tag/v100.3.1
[100.3.0]: https://github.com/Lifeni/with-work/releases/tag/v100.3.0
